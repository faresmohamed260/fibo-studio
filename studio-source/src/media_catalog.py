"""One immutable media store; SQLite owns aliases, references and reclamation.
The caller's project transaction owns reference changes. Blob publication uses
target-volume staging, full digest/byte verification, and a recoverable intent.
"""
from contextlib import contextmanager, closing
from pathlib import Path
import hashlib, os, re, shutil, sqlite3, threading, time, uuid
from project_domain import ProjectError

HEX=re.compile(r"[a-f0-9]{64}")
ALIAS=re.compile(r"[A-Za-z0-9_.-]{1,240}")
MEDIA_SQL=(
 """CREATE TABLE media_objects(digest TEXT PRIMARY KEY, size INTEGER NOT NULL CHECK(size >= 0),
    state TEXT NOT NULL CHECK(state IN ('ready','reclaiming')))""",
 """CREATE TABLE media_aliases(namespace TEXT NOT NULL, alias TEXT NOT NULL, digest TEXT NOT NULL REFERENCES media_objects(digest),
    PRIMARY KEY(namespace,alias))""",
 """CREATE TABLE media_references(owner_kind TEXT NOT NULL, owner_id TEXT NOT NULL, slot TEXT NOT NULL,
    digest TEXT NOT NULL REFERENCES media_objects(digest), PRIMARY KEY(owner_kind,owner_id,slot))""",
 """CREATE INDEX media_refs_digest ON media_references(digest)""",
 """CREATE TABLE media_pending(id TEXT PRIMARY KEY, digest TEXT NOT NULL, size INTEGER NOT NULL)""",
)
TABLES=('media_objects','media_aliases','media_references','media_pending')
_locks={};_guard=threading.Lock()
def root_lock(root):
    key=os.path.normcase(str(Path(root).resolve()))
    with _guard:return _locks.setdefault(key,threading.RLock())
@contextmanager
def publication_lock(db):
    """Cross-process admission/reclamation lock on the supported local store.
    No DB write lock is held while hashing/copying payload bytes.
    """
    path=Path(db).parent/'.media-owner.lock'
    if path.is_symlink() or path.is_junction():raise OSError("Redirected media lock.")
    f=path.open('a+b');locked=False
    try:
        if f.seek(0,2)==0:f.write(b'0');f.flush()
        until=time.monotonic()+15
        while not locked:
            try:
                f.seek(0)
                if os.name=='nt':
                    import msvcrt
                    msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
                else:
                    import fcntl
                    fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
                locked=True
            except OSError:
                if time.monotonic()>=until:raise OSError("Media store busy; retry.")
                time.sleep(.025)
        yield
    finally:
        if locked:
            f.seek(0)
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
            else:
                import fcntl
                fcntl.flock(f,fcntl.LOCK_UN)
        f.close()
def content_id(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def same_bytes(a,b):
    if a.stat().st_size!=b.stat().st_size:return False
    with a.open('rb') as x,b.open('rb') as y:
        while True:
            c=x.read(1024*1024);d=y.read(1024*1024)
            if c!=d:return False
            if not c:return True
def safe_file(path):
    path=Path(path)
    if not path.is_file() or path.is_symlink() or path.is_junction():raise FileNotFoundError("Media is missing or redirected.")
    return path
def safe_alias(value):
    if not isinstance(value,str) or not ALIAS.fullmatch(value) or value in ('.','..'):raise ValueError("Invalid media alias.")
    return value
def object_path(root,digest):
    if not isinstance(digest,str) or not HEX.fullmatch(digest):raise ValueError("Invalid media digest.")
    root=Path(root);parent=root/digest[:2]
    if root.is_symlink() or root.is_junction() or parent.is_symlink() or parent.is_junction():raise ValueError("Redirected media store.")
    return parent/(digest+'.png')
def verify_object(path,digest,size):
    safe_file(path)
    if path.stat().st_size!=size or content_id(path)!=digest:raise OSError("Media object failed integrity verification.")
    return path
def reserve_reference(c,kind,owner,slot,digest):
    row=c.execute("SELECT digest FROM media_references WHERE owner_kind=? AND owner_id=? AND slot=?",(kind,owner,slot)).fetchone()
    if row and row[0]!=digest:raise ValueError("Media reference conflict.")
    c.execute("INSERT OR IGNORE INTO media_references VALUES(?,?,?,?)",(kind,owner,slot,digest))
def register_object(c,namespace,alias,digest,size,owner_kind,owner_id,slot):
    row=c.execute("SELECT size,state FROM media_objects WHERE digest=?",(digest,)).fetchone()
    if row and (row[0]!=size or row[1]!='ready'):raise OSError("Media object unavailable.")
    c.execute("INSERT OR IGNORE INTO media_objects VALUES(?,?,'ready')",(digest,size))
    row=c.execute("SELECT digest FROM media_aliases WHERE namespace=? AND alias=?",(namespace,alias)).fetchone()
    if row and row[0]!=digest:raise ValueError("Media alias collision.")
    c.execute("INSERT OR IGNORE INTO media_aliases VALUES(?,?,?)",(namespace,alias,digest))
    reserve_reference(c,owner_kind,owner_id,slot,digest)
def copy_verified(source,destination,digest):
    source=safe_file(source);destination.parent.mkdir(parents=True,exist_ok=True)
    if destination.exists():
        if not same_bytes(source,safe_file(destination)):raise OSError("Media digest collision or corruption.")
        return
    pending=destination.parent/('.'+uuid.uuid4().hex+'.tmp')
    try:
        with source.open('rb') as a,pending.open('xb') as b:
            shutil.copyfileobj(a,b,1024*1024);b.flush();os.fsync(b.fileno())
        if content_id(pending)!=digest or not same_bytes(source,pending):raise OSError("Media changed during publication.")
        if destination.exists():
            if not same_bytes(source,safe_file(destination)):raise OSError("Media digest collision or corruption.")
        else:os.replace(pending,destination)
    finally:pending.unlink(missing_ok=True)

class MediaCatalog:
    def __init__(self,store,data_root=None):
        self.db=Path(store.db if hasattr(store,'db') else store)
        self.root=self.db.parent/'media-objects'
        self.data_root=Path(data_root or self.db.parent.parent)
        self.lock=root_lock(self.root)
    @contextmanager
    def connection(self,write=False):
        with closing(sqlite3.connect(self.db,timeout=15,isolation_level=None)) as c:
            c.execute('PRAGMA foreign_keys=ON');c.execute('PRAGMA synchronous=FULL')
            c.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
            try:yield c;c.commit()
            except BaseException:c.rollback();raise
    def path(self,digest):return object_path(self.root,digest)
    def _row(self,c,namespace,alias):
        return c.execute("""SELECT o.digest,o.size FROM media_aliases a JOIN media_objects o USING(digest)
            WHERE namespace=? AND alias=? AND o.state='ready'""",(namespace,alias)).fetchone()
    def _read(self,row):
        if not row:raise FileNotFoundError("Media reference not found.")
        return verify_object(self.path(row[0]),row[0],row[1])
    def resolve(self,namespace,alias,c=None):
        safe_alias(alias)
        if c is not None:return self._read(self._row(c,namespace,alias))
        with self.connection() as c:row=self._row(c,namespace,alias)
        return self._read(row)
    def resolve_owner(self,owner_kind,owner_id,slot):
        with self.connection() as c:
            row=c.execute("""SELECT o.digest,o.size FROM media_references r JOIN media_objects o USING(digest)
                WHERE owner_kind=? AND owner_id=? AND slot=? AND o.state='ready'""",(owner_kind,owner_id,slot)).fetchone()
        return self._read(row)
    def admit(self,source,namespace,alias,*,owner_kind,owner_id,slot):
        return self.admit_many(source,[(namespace,alias,owner_kind,owner_id,slot)])
    def admit_many(self,source,owners):
        source=safe_file(source);digest=content_id(source);size=source.stat().st_size;dest=self.path(digest)
        for namespace,alias,owner_kind,owner_id,slot in owners:safe_alias(alias)
        with self.lock,publication_lock(self.db):
            with self.connection(True) as c:
                for namespace,alias,owner_kind,owner_id,slot in owners:
                    row=self._row(c,namespace,alias)
                    if row and row[0]!=digest:raise ValueError("Media alias collision.")
                existing=c.execute("SELECT size,state FROM media_objects WHERE digest=?",(digest,)).fetchone()
                if existing and (existing[0]!=size or existing[1]!='ready'):raise OSError("Media object unavailable.")
                token=uuid.uuid4().hex;c.execute("INSERT INTO media_pending VALUES(?,?,?)",(token,digest,size))
            try:
                copy_verified(source,dest,digest)
                with self.connection(True) as c:
                    for namespace,alias,owner_kind,owner_id,slot in owners:register_object(c,namespace,alias,digest,size,owner_kind,owner_id,slot)
                    c.execute("DELETE FROM media_pending WHERE id=?",(token,))
            except BaseException:
                # An incomplete prepare without a promoted file is already
                # safe to forget. If bytes were promoted, retain the intent.
                if not dest.exists():
                    with self.connection(True) as c:c.execute("DELETE FROM media_pending WHERE id=?",(token,))
                raise
        return digest
    def retain(self,namespace,alias,*,owner_kind,owner_id,slot,c=None):
        if c is not None:
            row=self._row(c,namespace,alias)
            if not row:raise FileNotFoundError("Media reference not found.")
            self._read(row);reserve_reference(c,owner_kind,owner_id,slot,row[0]);return row[0]
        with self.lock,self.connection(True) as c:return self.retain(namespace,alias,owner_kind=owner_kind,owner_id=owner_id,slot=slot,c=c)
    def release_owner(self,owner_kind,owner_id,slot=None,c=None):
        if c is not None:
            if slot is None:c.execute("DELETE FROM media_references WHERE owner_kind=? AND owner_id=?",(owner_kind,owner_id))
            else:c.execute("DELETE FROM media_references WHERE owner_kind=? AND owner_id=? AND slot=?",(owner_kind,owner_id,slot))
            return
        with self.lock,self.connection(True) as c:self.release_owner(owner_kind,owner_id,slot,c=c)
    @contextmanager
    def pin(self,owner_kind,owner_id,slot):
        pin=uuid.uuid4().hex
        with self.lock,self.connection(True) as c:
            row=c.execute("SELECT digest FROM media_references WHERE owner_kind=? AND owner_id=? AND slot=?",(owner_kind,owner_id,slot)).fetchone()
            if not row:raise FileNotFoundError("Media reference not found.")
            reserve_reference(c,'reader',pin,'image',row[0])
        try:yield self.resolve_owner('reader',pin,'image')
        finally:self.release_owner('reader',pin)
    def collect(self):
        count=0
        with self.lock,publication_lock(self.db):
            with self.connection(True) as c:
                rows=c.execute("""SELECT digest FROM media_objects o WHERE NOT EXISTS
                    (SELECT 1 FROM media_references r WHERE r.digest=o.digest)
                    AND NOT EXISTS (SELECT 1 FROM media_pending p WHERE p.digest=o.digest)""").fetchall()
                for (digest,) in rows:c.execute("UPDATE media_objects SET state='reclaiming' WHERE digest=?",(digest,))
            for (digest,) in rows:
                with self.connection(True) as c:
                    if c.execute("SELECT 1 FROM media_references WHERE digest=?",(digest,)).fetchone():raise OSError("Media reclamation conflict.")
                    path=self.path(digest)
                    if path.is_symlink() or path.is_junction():raise OSError("Redirected media object.")
                    path.unlink(missing_ok=True)
                    c.execute("DELETE FROM media_aliases WHERE digest=?",(digest,))
                    c.execute("DELETE FROM media_objects WHERE digest=?",(digest,));count+=1
        return count
    def recover(self):
        with self.lock,publication_lock(self.db),self.connection(True) as c:
            # A prepared object may have been promoted before its alias commit.
            # Preserve unknown bytes with an explicit recovery owner, never
            # delete a live object to guess at incomplete intent.
            for token,digest,size in c.execute("SELECT id,digest,size FROM media_pending").fetchall():
                p=self.path(digest)
                if p.exists():
                    verify_object(p,digest,size)
                    c.execute("INSERT OR IGNORE INTO media_objects VALUES(?,?,'ready')",(digest,size))
                    if not c.execute("SELECT 1 FROM media_references WHERE digest=?",(digest,)).fetchone():
                        reserve_reference(c,'recovery',token,'image',digest)
                c.execute("DELETE FROM media_pending WHERE id=?",(token,))
        self.collect()


def media_file_response(path,**kwargs):
    """Keep canonical bytes pinned until aiohttp finishes the file send."""
    from aiohttp import web
    import asyncio
    path=Path(path)
    if path.parent.parent.name!='media-objects' or not HEX.fullmatch(path.stem):return web.FileResponse(path,**kwargs)
    cat=MediaCatalog(path.parent.parent.parent/'projects.sqlite3');token=uuid.uuid4().hex
    with cat.lock,cat.connection(True) as c:
        row=c.execute("SELECT size,state FROM media_objects WHERE digest=?",(path.stem,)).fetchone()
        if not row or row[1]!='ready':raise web.HTTPNotFound()
        reserve_reference(c,'reader',token,'image',path.stem)
    class PinnedResponse(web.FileResponse):
        async def prepare(self,request):
            try:return await super().prepare(request)
            finally:await asyncio.to_thread(cat.release_owner,'reader',token)
    return PinnedResponse(path,**kwargs)

@contextmanager
def pin_path(path):
    path=Path(path)
    if path.parent.parent.name!='media-objects' or not HEX.fullmatch(path.stem):
        yield path;return
    cat=MediaCatalog(path.parent.parent.parent/'projects.sqlite3');token=uuid.uuid4().hex
    with cat.lock,cat.connection(True) as c:
        row=c.execute("SELECT state FROM media_objects WHERE digest=?",(path.stem,)).fetchone()
        if not row or row[0]!='ready':raise FileNotFoundError('Media is unavailable.')
        reserve_reference(c,'reader',token,'image',path.stem)
    try:yield path
    finally:cat.release_owner('reader',token)
