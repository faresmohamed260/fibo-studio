"""Offline v3 media discovery, full-byte verification, and catalog population."""
import json, hashlib, os, re, shutil, uuid
from pathlib import Path
from media_catalog import content_id,copy_verified,object_path,register_object,reserve_reference,same_bytes,safe_file
from project_domain import ProjectError
from project_backup import _snapshot_ids

PNG=re.compile(r"[A-Za-z0-9_-]{1,236}\.png")
UUID=re.compile(r"[a-f0-9]{32}")
def matched_cutover_snapshot(root,saved):
    root=Path(root);saved=Path(saved);data=root.parent if root.name.lower()=="projects" else root
    parent=saved.parent;token=uuid.uuid4().hex;stage=parent/(".pending-cutover-"+token);final=parent/("cutover-v3-"+token)
    stage.mkdir();inventory={}
    try:
        base=stage/"data";dest_root=base/"projects"
        dest_root.mkdir(parents=True)
        with saved.open("rb") as a,(dest_root/"projects.sqlite3").open("xb") as b:
            shutil.copyfileobj(a,b,1024*1024);b.flush();os.fsync(b.fileno())
        inventory["projects/projects.sqlite3"]=content_id(dest_root/"projects.sqlite3")
        roots=[(root,dest_root)]
        if root.name.lower()=="projects":roots.extend((data/k,base/k) for k in ("assets","uploads","outputs"))
        for src,dst in roots:
            if not src.is_dir():continue
            for directory,names,files in os.walk(src,followlinks=False):
                current=Path(directory)
                names[:]=[n for n in names if n not in (".schema-backups","media-objects")]
                if current.is_symlink() or current.is_junction() or any((current/n).is_symlink() or (current/n).is_junction() for n in names):raise ProjectError("Unsafe legacy media directory.",409)
                for name in files:
                    if name in ("projects.sqlite3","projects.sqlite3-wal","projects.sqlite3-shm",".studio-maintenance.lock"):continue
                    original=safe_file(current/name);relative=original.relative_to(src);target=dst/relative
                    target.parent.mkdir(parents=True,exist_ok=True)
                    with original.open("rb") as a,target.open("xb") as b:
                        shutil.copyfileobj(a,b,1024*1024);b.flush();os.fsync(b.fileno())
                    d=content_id(original)
                    if content_id(target)!=d or not same_bytes(original,target):raise ProjectError("Migration rollback copy failed.",409)
                    inventory[target.relative_to(base).as_posix()]=d
        for name,d in inventory.items():
            if content_id(base/name)!=d:raise ProjectError("Migration rollback verification failed.",409)
        (stage/"manifest.json").write_text(json.dumps(inventory,sort_keys=True),encoding="utf-8")
        stage.rename(final);return final
    finally:
        if stage.exists():shutil.rmtree(stage)

def migrate_media(c,root,saved):
    root=Path(root);data=root.parent;items={};sources={};owners=[]
    def add(ns,alias,path,kind,owner,slot='image'):
        path=safe_file(path);digest=content_id(path);size=path.stat().st_size
        key=(ns,alias)
        if key in items and items[key][0]!=digest:raise ProjectError("Ambiguous media alias during migration.",409)
        items[key]=(digest,size,path);sources.setdefault(digest,path);owners.append((kind,owner,slot,digest))
        return digest
    def scan(folder,ns,kind):
        if not folder.is_dir():return
        if folder.is_symlink() or folder.is_junction():raise ProjectError("Redirected legacy storage.",409)
        for p in folder.iterdir():
            if PNG.fullmatch(p.name):
                add(ns,p.name,p,kind,ns+':'+p.name)
    # Public and private identities are distinct. Unqualified input aliases
    # must not resolve to different bytes in any of the three old namespaces.
    scan(root/'workspace-media'/'inputs','input','migration')
    scan(root/'workspace-media'/'masks','mask','migration')
    scan(root/'workspace-media'/'results','result','migration')
    if root.name.lower()=='projects':
        scan(data/'uploads','upload','library')
        scan(data/'outputs','output','library')
        saved_assets=data/'assets'
        if saved_assets.is_dir():
            for p in saved_assets.iterdir():
                if p.is_dir() and UUID.fullmatch(p.name) and (p/'asset.json').is_file():
                    add('saved',p.name,p/'image.png','library','saved:'+p.name)
    for name in set(k[1] for k in items if k[0] in ('input','mask','upload')):
        matches=[v for k,v in items.items() if k[1]==name and k[0] in ('input','mask','upload')]
        if len({v[0] for v in matches})>1:raise ProjectError("Conflicting legacy input aliases; media migration refused.",409)
    for aid,size in c.execute("SELECT id,bytes FROM assets"):
        p=root/'assets'/(aid+'.png')
        if not p.is_file() or p.stat().st_size!=size or content_id(p)!=aid:raise ProjectError("Missing or corrupt legacy asset.",409)
        add('legacy',aid,p,'migration','legacy:'+aid)
    for pid,aid in c.execute("SELECT project_id,asset_id FROM project_assets"):
        owners.append(('legacy_project',pid,aid,items['legacy',aid][0]))
    for pid,rev,raw in c.execute("SELECT project_id,revision,snapshot FROM studio_workspace_revisions"):
        try:names=set(_snapshot_ids(json.loads(raw)))
        except Exception as exc:raise ProjectError("Invalid project media references.",409) from exc
        for name in names:
            rows=[items[k] for k in (('input',name),('mask',name),('upload',name)) if k in items]
            if not rows:raise ProjectError("Missing required workspace media.",409)
            owners.append(('project_revision',f'{pid}:{rev}',name,rows[0][0]))
    from workspace_media import request_media_names
    def input_digest(name):
        rows=[items[k] for k in (('input',name),('mask',name),('upload',name)) if k in items]
        if not rows or len({v[0] for v in rows})!=1:raise ProjectError("Missing or conflicting History media.",409)
        return rows[0][0]
    if root.name.lower()=='projects':
        hidden_path=data/'assets'/'hidden-media.json'
        if hidden_path.is_file():
            try:hidden=set(json.loads(hidden_path.read_text(encoding='utf-8')))
            except Exception as exc:raise ProjectError("Invalid Library visibility metadata.",409) from exc
            owners=[edge for edge in owners if not (edge[0]=='library' and edge[1] in hidden)]
        for file in (data/'outputs'/'.studio-history').glob('*.json'):
            try:
                record=json.loads(file.read_text(encoding='utf-8'))
                if record.get('id')!=file.stem or not isinstance(record.get('images'),list):raise ValueError('Invalid History')
                visible=[i for i in record['images'] if not i.get('removed')]
                if not visible:continue
                names=request_media_names(record.get('settings',{}))
                for image in visible:
                    name=image['filename'];rows=[items[k] for k in (('output',name),('result',name)) if k in items]
                    if not rows or len({v[0] for v in rows})!=1:raise ProjectError('Missing or conflicting History output.',409)
                    owners.append(('history',file.stem,'output:'+name,rows[0][0]));names.update(request_media_names(image.get('settings',{})))
                for name in names:owners.append(('history',file.stem,'source:'+name,input_digest(name)))
            except (KeyError,TypeError,ValueError) as exc:raise ProjectError('Invalid History media metadata.',409) from exc
    for jid,raw in c.execute('SELECT id,results_json FROM studio_render_journal'):
        try:
            for image in json.loads(raw):
                n=image.get('filename');rows=[items[k] for k in (('output',n),('result',n)) if k in items]
                if rows:owners.append(('job',jid,'output:'+n,rows[0][0]))
        except (ValueError,TypeError,AttributeError) as exc:raise ProjectError('Invalid render journal media metadata.',409) from exc
    # Keep all discovered old media as migration-protected until old draft and
    # history ownership is reconciled; never infer garbage from absent owners.
    for ns,alias in items:
        digest,size,path=items[ns,alias]
        owners.append(('migration',ns+':'+alias,'image',digest))
    # No media mutation before successful inventory/reference verification.
    matched_cutover_snapshot(root,saved)
    for digest,path in sources.items():copy_verified(path,object_path(root/'media-objects',digest),digest)
    for (ns,alias),(digest,size,_) in items.items():
        register_object(c,ns,alias,digest,size,'migration',ns+':'+alias,'image')
    for kind,owner,slot,digest in owners:reserve_reference(c,kind,owner,slot,digest)
