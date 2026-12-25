"""Stable workspace media aliases over the central immutable catalog."""
from pathlib import Path
import os,uuid
from media_catalog import MediaCatalog,content_id,safe_file
from project_domain import ProjectError

def private_folder(public_root,kind):
    return Path(public_root).parent/'projects'/'workspace-media'/kind
def has_catalog(db):
    import sqlite3
    from contextlib import closing
    with closing(sqlite3.connect(Path(db).resolve().as_uri()+"?mode=ro",uri=True)) as c:
        version=c.execute("PRAGMA user_version").fetchone()[0]
        exists=bool(c.execute("SELECT 1 FROM sqlite_master WHERE name='media_objects'").fetchone())
        if version>=4 and not exists:raise ProjectError("Missing media catalog; reopen a verified store.",409)
        return exists
def catalog_for(public_root):
    data=Path(public_root).parent;db=data/'projects'/'projects.sqlite3'
    if not db.exists():
        from project_store import ProjectStore
        ProjectStore(db.parent)
    return MediaCatalog(db,data)
def role(folder):
    f=Path(folder)
    if f.parent.name=='workspace-media':
        ns={'inputs':'input','masks':'mask','results':'result'}[f.name]
        return f.parent.parent.parent/'uploads',ns
    if f.name in ('uploads','outputs'):return f,{'uploads':'upload','outputs':'output'}[f.name]
    raise ValueError("Unsupported media publication directory.")
def try_resolve(catalog,namespace,name):
    try:return catalog.resolve(namespace,name)
    except FileNotFoundError:return None
def input_path(uploads,name):
    # Logical IDs remain stable. Compatibility files are only used if not
    # yet admitted (legacy input or worker staging), never if an admitted
    # object is missing/corrupt.
    uploads=Path(uploads);db=uploads.parent/'projects'/'projects.sqlite3'
    if db.is_file() and has_catalog(db):
        cat=MediaCatalog(db)
        with cat.connection() as c:
            rows=[cat._row(c,ns,name) for ns in ('mask','input','upload')]
            rows=[r for r in rows if r]
        if rows:
            if len({r[0] for r in rows})!=1:raise OSError("Conflicting media aliases.")
            return cat._read(rows[0])
    for f in ('masks','inputs'):
        p=private_folder(uploads,f)/name
        if p.is_file():return p
    return uploads/name
def result_path(outputs,name):
    outputs=Path(outputs);db=outputs.parent/'projects'/'projects.sqlite3'
    if db.is_file() and has_catalog(db):
        cat=MediaCatalog(db)
        with cat.connection() as c:
            rows=[cat._row(c,ns,name) for ns in ('result','output')];rows=[r for r in rows if r]
        if rows:
            if len({r[0] for r in rows})!=1:raise OSError("Conflicting output aliases.")
            return cat._read(rows[0])
    p=private_folder(outputs,'results')/name
    return p if p.is_file() else outputs/name
def result_target(outputs,name):
    # Existing producers render into private staging. Publication after the
    # producer closes the file is owned by publish_result.
    root=private_folder(outputs,'results');root.mkdir(parents=True,exist_ok=True);return root/name
def publish_alias(source,folder,*,move=False,alias=None,owner_kind=None):
    source,folder=Path(source),Path(folder);pub,ns=role(folder);cat=catalog_for(pub)
    digest=content_id(source)
    with cat.lock:
        if alias is None:
            alias=digest[:32]+'.png'
            with cat.connection() as c:
                # Old unqualified input names may be shared across these roles
                # only when they resolve to identical bytes.
                scope=('input','mask','upload') if ns in ('input','mask','upload') else (ns,)
                conflicts=[cat._row(c,k,alias) for k in scope]
                if any(r and r[0]!=digest for r in conflicts):alias=uuid.uuid4().hex+'.png'
        kind=owner_kind or ('library' if ns in ('upload','output') else 'draft')
        owner=ns+':'+alias
        digest=cat.admit(source,ns,alias,owner_kind=kind,owner_id=owner,slot='image')
        target=cat.resolve(ns,alias)
        if move and source.resolve()!=target.resolve():source.unlink()
        return alias,target
def publish(source,folder,*,move=False):
    return publish_alias(source,folder,move=move)[1]
def workspace_source(source,uploads):
    return publish_alias(source,private_folder(uploads,'inputs'))[0]
def prepare_workspace_media(store,uploads,names,verified=None):
    cat=MediaCatalog(store,Path(uploads).parent)
    for name in set(names):
        if not name:continue
        with cat.connection() as c:
            rows=[cat._row(c,ns,name) for ns in ('input','mask','upload')]
            rows=[r for r in rows if r]
        if rows:
            if len({r[0] for r in rows})!=1:raise ProjectError("Conflicting source aliases.",409)
            path=cat.path(rows[0][0])
            if verified is None or verified.get(name)!=path or not path.is_file() or path.stat().st_size!=rows[0][1]:cat._read(rows[0])
            continue
        p=input_path(uploads,name)
        if not p.is_file():raise ProjectError("A layer image is missing. Project was not saved.")
        ns='upload' if p.parent==Path(uploads) else ('mask' if p.parent.name=='masks' else 'input')
        kind='library' if ns=='upload' else 'migration'
        cat.admit(p,ns,name,owner_kind=kind,owner_id=ns+':'+name,slot='image')
    return cat
def retain_revision(c,cat,pid,revision,names):
    for name in set(names):
        if not name:continue
        rows=[cat._row(c,ns,name) for ns in ('input','mask','upload')];rows=[r for r in rows if r]
        if not rows or len({r[0] for r in rows})!=1:raise ProjectError("Missing or conflicting project media.",409)
        path=cat.path(rows[0][0])
        if not path.is_file() or path.stat().st_size!=rows[0][1]:raise ProjectError("Missing or corrupt project media.",409)
        from media_catalog import reserve_reference
        reserve_reference(c,'project_revision',f'{pid}:{revision}',name,rows[0][0])

def request_media_names(data):
    """Recognize media-bearing fields, never arbitrary prompt strings."""
    if not isinstance(data,dict):return set()
    import re
    pattern=re.compile(r'[0-9a-f]{32}\.png')
    values=[]
    for key in ('source','mask','layer_source','replacement','ref2','ref3','ref4'):
        values.append(data.get(key))
    for key in ('sources','references','refs'):
        v=data.get(key)
        if isinstance(v,list):values.extend(v)
        elif isinstance(v,dict):values.extend(v.values())
    settings=data.get('settings')
    if isinstance(settings,dict):values.extend(request_media_names(settings))
    return {v for v in values if isinstance(v,str) and pattern.fullmatch(v)}

def publish_output(source,outputs,filename,*,private=False,run_id=None):
    source=Path(source);outputs=Path(outputs);cat=catalog_for(outputs);ns='result' if private else 'output'
    owner=run_id or filename
    d=cat.admit(source,ns,filename,owner_kind='history',owner_id=owner,slot='output:'+filename)
    if not private:cat.retain(ns,filename,owner_kind='library',owner_id='output:'+filename,slot='image')
    target=cat.resolve(ns,filename)
    if source.resolve()!=target.resolve():source.unlink(missing_ok=True)
    return target

def retain_history(run,uploads,outputs):
    cat=catalog_for(uploads);names=request_media_names(run.get('settings',{}))
    visible=[i for i in run.get('images',[]) if not i.get('removed')]
    for entry in visible:names.update(request_media_names(entry.get('settings',{})))
    if visible:
        # All real admitted sources are immutable. Imported older fixture paths
        # can be admitted on demand, never overwrite a prior alias.
        for name in names:
            p=input_path(uploads,name)
            if p.is_file():
                prepare_workspace_media(cat.db,uploads,[name])
                with cat.connection(True) as c:
                    rows=[cat._row(c,ns,name) for ns in ('input','mask','upload')]
                    rows=[r for r in rows if r]
                    if rows:
                        from media_catalog import reserve_reference
                        reserve_reference(c,'history',run['id'],'source:'+name,rows[0][0])
    for entry in visible:
        filename=entry['filename'];p=result_path(outputs,filename)
        if not p.is_file():continue
        with cat.connection() as c:
            rows=[cat._row(c,ns,filename) for ns in ('result','output')]
            rows=[r for r in rows if r]
        if rows:
            with cat.connection(True) as c:
                from media_catalog import reserve_reference
                reserve_reference(c,'history',run['id'],'output:'+filename,rows[0][0])
        else:
            publish_output(p,outputs,filename,private=p.parent!=Path(outputs),run_id=run['id'])
    return cat



def advance_output(source,outputs,filename,run_id):
    cat=catalog_for(outputs);token=uuid.uuid4().hex
    with cat.lock:
        with cat.connection() as c:
            rows=[(ns,cat._row(c,ns,filename)) for ns in ('result','output')];rows=[(ns,r) for ns,r in rows if r]
        if not rows:
            old=result_path(outputs,filename)
            publish_output(old,outputs,filename,private=old.parent!=Path(outputs),run_id=run_id)
            with cat.connection() as c:
                rows=[(ns,cat._row(c,ns,filename)) for ns in ('result','output')];rows=[(ns,r) for ns,r in rows if r]
        new=cat.admit(source,'correction',token,owner_kind='correction_pending',owner_id=token,slot='image')
        from media_catalog import reserve_reference
        with cat.connection(True) as c:
            for ns,row in rows:
                reserve_reference(c,'history_revision',run_id+':'+token,'output:'+filename,row[0])
                c.execute('UPDATE media_aliases SET digest=? WHERE namespace=? AND alias=?',(new,ns,filename))
            c.execute("UPDATE media_references SET digest=? WHERE owner_kind='history' AND owner_id=? AND slot=?",(new,run_id,'output:'+filename))
            c.execute("UPDATE media_references SET digest=? WHERE owner_kind='library' AND owner_id=? AND slot='image'",(new,'output:'+filename))
            c.execute("DELETE FROM media_aliases WHERE namespace='correction' AND alias=?",(token,))
            cat.release_owner('correction_pending',token,c=c)
        Path(source).unlink(missing_ok=True)
        return cat.path(new)


def publish_public_upload(source,uploads):
    source=Path(source);cat=catalog_for(uploads);digest=content_id(source);alias=digest[:32]+'.png'
    with cat.lock:
        with cat.connection() as c:
            rows=[cat._row(c,ns,alias) for ns in ('input','mask','upload')]
            if any(row and row[0]!=digest for row in rows):alias=uuid.uuid4().hex+'.png'
        d=cat.admit_many(source,[('input',alias,'draft','input:'+alias,'image'),('upload',alias,'library','upload:'+alias,'image')])
        if source.resolve()!=cat.path(d).resolve():source.unlink()
        return alias
