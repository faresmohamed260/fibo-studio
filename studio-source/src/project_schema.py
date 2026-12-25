"""Own the SQLite schema, compatibility decisions and transactional upgrades."""
from contextlib import closing, contextmanager, nullcontext
from functools import lru_cache
from pathlib import Path
import os
import re
import sqlite3
import uuid
from project_domain import ProjectError

CURRENT_SCHEMA_VERSION = 4
# No documented pre-v3 versioned migrations exist. Future releases must declare
# each audited consecutive transition here, and update the canonical target shape.
VERSION_MIGRATIONS = {}
from media_catalog import MEDIA_SQL, TABLES as MEDIA_TABLES
CORE_SCHEMA = (
    """CREATE TABLE projects(id TEXT PRIMARY KEY, name TEXT NOT NULL, revision INTEGER NOT NULL,
        created TEXT NOT NULL, updated TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0)""",
    """CREATE TABLE revisions(project_id TEXT NOT NULL REFERENCES projects(id), revision INTEGER NOT NULL,
        document TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(project_id,revision))""",
    """CREATE TABLE assets(id TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL,
        bytes INTEGER NOT NULL, created TEXT NOT NULL)""",
    """CREATE TABLE project_assets(project_id TEXT NOT NULL REFERENCES projects(id), asset_id TEXT NOT NULL REFERENCES assets(id),
        name TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(project_id,asset_id))""",
    """CREATE TABLE document_history(project_id TEXT PRIMARY KEY REFERENCES projects(id),
        past TEXT NOT NULL DEFAULT '[]', future TEXT NOT NULL DEFAULT '[]')""",
    """CREATE TABLE document_requests(project_id TEXT NOT NULL REFERENCES projects(id), request_id TEXT NOT NULL,
        payload_hash TEXT NOT NULL, result_revision INTEGER NOT NULL, PRIMARY KEY(project_id,request_id))""",
)
CORE_TABLES = ('projects','revisions','assets','project_assets','document_history','document_requests')
WORKSPACE_SQL = """CREATE TABLE studio_workspace_revisions(
    project_id TEXT NOT NULL, revision INTEGER NOT NULL, snapshot TEXT NOT NULL,
    PRIMARY KEY(project_id,revision), FOREIGN KEY(project_id,revision) REFERENCES revisions(project_id,revision))"""
FORMATS_SQL = """CREATE TABLE project_formats(
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, version INTEGER NOT NULL CHECK(version > 0))"""
FORMAT_TRIGGERS = (
    """CREATE TRIGGER project_format_create AFTER INSERT ON projects BEGIN
          INSERT INTO project_formats(project_id,kind,version) VALUES(NEW.id,'legacy',1); END""",
    """CREATE TRIGGER project_format_first_workspace
        AFTER INSERT ON studio_workspace_revisions WHEN NEW.revision=1
          AND (SELECT revision FROM projects WHERE id=NEW.project_id)=1
          AND NOT EXISTS(SELECT 1 FROM project_assets WHERE project_id=NEW.project_id)
          AND NOT EXISTS(SELECT 1 FROM document_history WHERE project_id=NEW.project_id)
        BEGIN UPDATE project_formats SET kind='workspace'
          WHERE project_id=NEW.project_id AND kind='legacy' AND version=1; END""",
)
JOURNAL = 'studio_render_journal'
JOURNAL_BASE = ('id','kind','state','updated_at','results_json')
JOURNAL_ADDITIONS = (
    ('project_id','TEXT'), ('error_code','TEXT'),
    ('partial_errors_json',"TEXT NOT NULL DEFAULT '[]'"),
    ('history_error','INTEGER NOT NULL DEFAULT 0'),
)
JOURNAL_SQL = """CREATE TABLE studio_render_journal(
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, state TEXT NOT NULL,
    updated_at REAL NOT NULL, results_json TEXT NOT NULL DEFAULT '[]',
    project_id TEXT, error_code TEXT, partial_errors_json TEXT NOT NULL DEFAULT '[]',
    history_error INTEGER NOT NULL DEFAULT 0)"""
JOURNAL_INDEX = 'studio_render_project_state'
JOURNAL_INDEX_SQL = """CREATE INDEX studio_render_project_state ON studio_render_journal(project_id,state)"""
TRIGGERS = ('project_format_create','project_format_first_workspace')

def incompatible(detail):
    return ProjectError("Incompatible project database schema. "+detail+
                        " Use a compatible Studio release or a verified backup; no database changes were applied.",409)

def version(c):
    return c.execute('PRAGMA user_version').fetchone()[0]

def objects(c,kind):
    return {row[0]:row[1] for row in c.execute(
        "SELECT name,sql FROM sqlite_master WHERE type=? AND name NOT LIKE 'sqlite_%'",(kind,))}

def signature(c,table):
    return ({r[1]:tuple(r[2:]) for r in c.execute('PRAGMA table_info('+table+')')},
            sorted(tuple(r[2:])+(r[1],) for r in c.execute('PRAGMA foreign_key_list('+table+')')))

def normalized(sql):
    pieces=re.split(r"('(?:''|[^'])*')",sql)
    return ''.join(piece if i%2 else ''.join(piece.lower().replace('if not exists','').split())
                   for i,piece in enumerate(pieces))

@lru_cache(maxsize=1)
def canonical(schema_version=None):
    with closing(sqlite3.connect(':memory:')) as c:
        for sql in (*CORE_SCHEMA,WORKSPACE_SQL,FORMATS_SQL,*FORMAT_TRIGGERS,JOURNAL_SQL,JOURNAL_INDEX_SQL,*(MEDIA_SQL if (schema_version or CURRENT_SCHEMA_VERSION)>=4 else ())):
            c.execute(sql)
        return {t:signature(c,t) for t in objects(c,'table')},objects(c,'trigger'),objects(c,'index'),objects(c,'table')

def inspect_schema(c,*,allow_empty=False,expected_version=None):
    """Read-only shape validation. Return the exact known additive work, never infer missing core tables."""
    v=version(c);tables=objects(c,'table');triggers=objects(c,'trigger');views=objects(c,'view');indices=objects(c,'index')
    if v==0 and allow_empty and not (tables or triggers or views or indices):
        return ('initialize',)
    expected_version=expected_version or CURRENT_SCHEMA_VERSION
    if v!=expected_version:
        raise incompatible(f"Found version {v}; expected {expected_version}.")
    specs,expected_triggers,expected_indices,expected_tables=canonical(expected_version)
    unknown=set(tables)-set(specs)-{'ai_jobs'}
    if unknown or views or set(triggers)-set(expected_triggers) or set(indices)-set(expected_indices):
        raise incompatible("Unrecognized database structure.")
    for name in (*CORE_TABLES,*(MEDIA_TABLES if expected_version>=4 else ())):
        if name not in tables or signature(c,name)!=specs[name] or tuple(signature(c,name)[0])!=tuple(specs[name][0]) or normalized(tables[name])!=normalized(expected_tables[name]):
            raise incompatible(f"Required table {name} is missing or malformed.")
    for name in ('studio_workspace_revisions','project_formats'):
        if name in tables and (signature(c,name)!=specs[name] or tuple(signature(c,name)[0])!=tuple(specs[name][0]) or normalized(tables[name])!=normalized(expected_tables[name])):
            raise incompatible(f"Table {name} is malformed.")
    if 'project_formats' in tables:
        if 'studio_workspace_revisions' not in tables or set(triggers)!=set(expected_triggers):
            raise incompatible("Project format metadata is incomplete.")
        if any(normalized(triggers[t])!=normalized(expected_triggers[t]) for t in TRIGGERS):
            raise incompatible("Project format protection triggers are malformed.")
    elif triggers:
        raise incompatible("Unexpected project-format triggers.")
    if 'ai_jobs' in tables and not {'id','project_id','state','request','candidates'}.issubset(signature(c,'ai_jobs')[0]):
        raise incompatible("Legacy job table is malformed.")
    if JOURNAL in tables:
        actual,fks=signature(c,JOURNAL);expected,expected_fks=specs[JOURNAL]
        if not set(JOURNAL_BASE).issubset(actual) or set(actual)-set(expected) or fks!=expected_fks or any(actual[k]!=expected[k] for k in actual):
            raise incompatible("Render journal structure is malformed.")
        if JOURNAL_INDEX in indices and normalized(indices[JOURNAL_INDEX])!=normalized(expected_indices[JOURNAL_INDEX]):
            raise incompatible("Render journal index is malformed.")
    elif JOURNAL_INDEX in indices:
        raise incompatible("Render journal index has no journal.")
    if expected_version>=4 and ("media_refs_digest" not in indices or normalized(indices["media_refs_digest"])!=normalized(expected_indices["media_refs_digest"])):raise incompatible("Media reference index is missing or malformed.")
    work=[]
    if 'project_formats' not in tables:work.append('project-formats')
    if JOURNAL not in tables or set(signature(c,JOURNAL)[0])!=set(specs[JOURNAL][0]) or JOURNAL_INDEX not in indices:
        work.append('render-journal')
    return tuple(work)

def install_formats(c,verify_formats):
    tables=objects(c,'table')
    verify_formats(c)
    if 'studio_workspace_revisions' not in tables:c.execute(WORKSPACE_SQL)
    c.execute(FORMATS_SQL)
    c.execute("""INSERT INTO project_formats(project_id,kind,version)
        SELECT p.id,CASE WHEN EXISTS(SELECT 1 FROM studio_workspace_revisions s
        WHERE s.project_id=p.id) THEN 'workspace' ELSE 'legacy' END,1 FROM projects p""")
    for sql in FORMAT_TRIGGERS:c.execute(sql)
    verify_formats(c)

def install_journal(c):
    if JOURNAL not in objects(c,'table'):
        c.execute(JOURNAL_SQL)
    else:
        columns=signature(c,JOURNAL)[0]
        for name,definition in JOURNAL_ADDITIONS:
            if name not in columns:c.execute(f'ALTER TABLE {JOURNAL} ADD COLUMN {name} {definition}')
    if JOURNAL_INDEX not in objects(c,'index'):c.execute(JOURNAL_INDEX_SQL)

@contextmanager
def exclusive(root):
    """Same process/maintenance lock, moved here to gate schema writes."""
    root=Path(root);root.mkdir(parents=True,exist_ok=True)
    f=(root/'.studio-maintenance.lock').open('a+b')
    locked=False
    try:
        if f.seek(0,2)==0:f.write(b'\0');f.flush()
        f.seek(0)
        try:
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
            locked=True
        except OSError as e:raise ProjectError('Project store is in use; stop Studio and other maintenance first.',409) from e
        yield
    finally:
        try:
            if locked:
                f.seek(0)
                if os.name=='nt':
                    import msvcrt
                    msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
                else:
                    import fcntl
                    fcntl.flock(f,fcntl.LOCK_UN)
        finally:f.close()

def read_connection(path):
    return sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True,timeout=15)

def check_integrity(c):
    if c.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or c.execute('PRAGMA foreign_key_check').fetchone():
        raise incompatible('Integrity or foreign-key verification failed.')

def snapshot(path,expected_version,snapshot_dir):
    """Called while a separate BEGIN IMMEDIATE connection reserves the writer.
    Source backup reads the committed state including WAL, before any schema DDL."""
    destination=Path(snapshot_dir)
    destination.mkdir(parents=True,exist_ok=True)
    name=f'pre-migration-v{expected_version}-{uuid.uuid4().hex}.sqlite3'
    final=destination/name
    pending=destination/('.'+name+'.tmp')
    try:
        with closing(read_connection(path)) as src, closing(sqlite3.connect(pending)) as dst:
            if version(src)!=expected_version:raise incompatible('Snapshot source version changed.')
            src.backup(dst)
            dst.execute('PRAGMA journal_mode=DELETE')
            if version(dst)!=expected_version:raise incompatible('Snapshot version mismatch.')
            check_integrity(dst)
        with pending.open('r+b') as stream:os.fsync(stream.fileno())
        # UUID path is unique. Do not replace any existing backup.
        if final.exists():raise incompatible('Snapshot destination already exists.')
        pending.rename(final)
        return final
    finally:
        pending.unlink(missing_ok=True)

@contextmanager
def writer(path):
    with closing(sqlite3.connect(path,timeout=15,isolation_level=None)) as c:
        c.execute('PRAGMA foreign_keys=ON');c.execute('PRAGMA synchronous=FULL')
        try:
            c.execute('BEGIN IMMEDIATE')
            yield c
            if not c.in_transaction:raise incompatible('Migration transaction was interrupted.')
            c.commit()
        except BaseException:
            if c.in_transaction:c.rollback()
            raise

def safe_callback(c,callback):
    """Prevent a migration callback from escaping its transaction via SQL."""
    def authorize(action,arg1,arg2,_db,_trigger):
        if action in (sqlite3.SQLITE_TRANSACTION,sqlite3.SQLITE_SAVEPOINT,sqlite3.SQLITE_ATTACH,sqlite3.SQLITE_DETACH):
            return sqlite3.SQLITE_DENY
        if action==sqlite3.SQLITE_PRAGMA and arg2 is not None and (arg1 or '').lower() not in (
                'table_info','table_xinfo','foreign_key_list','foreign_key_check',
                'index_list','index_info','index_xinfo','integrity_check','quick_check'):
            return sqlite3.SQLITE_DENY
        return sqlite3.SQLITE_OK
    c.set_authorizer(authorize)
    try:callback(c)
    finally:c.set_authorizer(None)
    if not c.in_transaction:raise incompatible('Migration callback escaped its transaction.')

def migration_plan(start,target,migrations):
    if type(target) is not int or target<start:raise incompatible('Automatic schema downgrade is not supported.')
    steps=[];v=start
    while v<target:
        step=migrations.get(v)
        if not isinstance(step,(list,tuple)) or len(step)!=2 or step[0]!=v+1 or not callable(step[1]):
            raise incompatible(f'Missing supported migration from version {v}.')
        steps.append((v,step[0],step[1]));v=step[0]
    return steps

def migrate_database(path,target,migrations,validate,snapshot_dir):
    """Ordered version transitions for future real schemas; production remains v3.
    Each transition is (next_version, transactional callback); the whole chain is atomic."""
    path=Path(path)
    if not path.is_file():raise incompatible('Migration source database does not exist.')
    try:
        with writer(path) as c:
            start=version(c)
            steps=migration_plan(start,target,migrations)
            if not steps:
                safe_callback(c,validate);return None
            check_integrity(c)
            saved=snapshot(path,start,snapshot_dir)
            for old,new,fn in steps:
                if version(c)!=old:raise incompatible('Unexpected migration source version.')
                safe_callback(c,lambda c:fn(c,saved)) if old==3 and fn is migrate_v3_media else safe_callback(c,fn)
                if version(c)!=old:raise incompatible('Migration callback changed the schema version.')
                c.execute(f'PRAGMA user_version={new}')
            safe_callback(c,validate)
            check_integrity(c)
            if version(c)!=target:raise incompatible('Migration target version was not reached.')
            return saved
    except ProjectError:raise
    except Exception as exc:
        raise incompatible('The migration or its backup could not be completed.') from exc

def initialize_project_database(path,install_project_formats,verify_formats,*,guard_held=False):
    """Bootstrap or upgrade only audited v3 layouts. Current WAL stores need only structural validation."""
    path=Path(path)
    try:
        if path.is_file():
            with closing(read_connection(path)) as c:
                found=version(c)
                if 0<found<CURRENT_SCHEMA_VERSION:
                    migration_plan(found,CURRENT_SCHEMA_VERSION,VERSION_MIGRATIONS)
                    work=('version-chain',)
                else:
                    work=inspect_schema(c,allow_empty=True)
                already_wal=c.execute('PRAGMA journal_mode').fetchone()[0]=='wal'
            if not work and already_wal:return
        context=nullcontext() if guard_held else exclusive(path.parent)
        with context:
            if path.is_file():
                with closing(read_connection(path)) as c:found=version(c)
                if 0<found<CURRENT_SCHEMA_VERSION:
                    def validate_target(c):
                        if inspect_schema(c):raise incompatible('Version migration did not produce the canonical target.')
                        verify_formats(c)
                    migrate_database(path,CURRENT_SCHEMA_VERSION,VERSION_MIGRATIONS,
                                     validate_target,path.parent/'.schema-backups')
            with writer(path) as c:
                work=inspect_schema(c,allow_empty=True)
                if work==('initialize',):
                    for sql in CORE_SCHEMA:c.execute(sql)
                    safe_callback(c,install_project_formats)
                    install_journal(c)
                    for sql in MEDIA_SQL:c.execute(sql)
                    c.execute(f'PRAGMA user_version={CURRENT_SCHEMA_VERSION}')
                elif work:
                    check_integrity(c)
                    snapshot(path,CURRENT_SCHEMA_VERSION,path.parent/'.schema-backups')
                    if 'project-formats' in work:safe_callback(c,install_project_formats)
                    if 'render-journal' in work:install_journal(c)
                if work:
                    if inspect_schema(c):raise incompatible('Schema initialization was incomplete.')
                    verify_formats(c)
                    check_integrity(c)
            # A verified restore uses DELETE journaling. Re-establish WAL under the same
            # exclusive lock, not on a rejected or ordinary already-current WAL database.
            try:
                with closing(sqlite3.connect(path,timeout=15,isolation_level=None)) as c:
                    if c.execute('PRAGMA journal_mode=WAL').fetchone()[0]!='wal':
                        raise sqlite3.OperationalError('WAL mode unavailable')
            except sqlite3.Error as exc:
                raise ProjectError("Project schema verified, but WAL mode could not be enabled. "
                                   "Stop other processes and reopen Studio; preserve the database.",409) from exc
    except ProjectError:raise
    except Exception as exc:
        raise incompatible('The project database could not be safely initialized or upgraded.') from exc

def migrate_v3_media(c,saved):
    work=inspect_schema(c,expected_version=3)
    from project_store import verify_project_formats
    if 'project-formats' in work:install_formats(c,verify_project_formats)
    if 'render-journal' in work:install_journal(c)
    for sql in MEDIA_SQL:c.execute(sql)
    from media_migration import migrate_media
    db=Path(c.execute('PRAGMA database_list').fetchone()[2])
    migrate_media(c,db.parent,saved)

VERSION_MIGRATIONS[3]=(4,migrate_v3_media)
