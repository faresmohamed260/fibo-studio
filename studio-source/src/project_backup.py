"""Verified project-store backup and restore to a new directory."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import sqlite3
import tempfile

from project_store import ProjectError, verify_project_formats
from workspace_media import input_path


MANIFEST = "backup-manifest.json"
BLOB_ID = re.compile(r"[0-9a-f]{64}")
MEDIA_ID = re.compile(r"[0-9a-f]{32}\.png")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _read_db(path):
    return sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=15)


def _layer_ids(layer):
    for key in ("path", "maskPath"):
        if layer.get(key) is not None:
            yield layer[key]
    for stack in ("undoRevisions", "redoRevisions"):
        for revision in layer.get(stack, []):
            state = revision["state"]
            for key in ("path", "maskPath"):
                if state.get(key) is not None:
                    yield state[key]


def _collection_ids(collection):
    for layer in collection["layers"]:
        yield from _layer_ids(layer)
    for stack in ("undo", "redo"):
        for revision in (collection.get("history") or {}).get(stack, []):
            yield from _collection_ids(revision["state"])


def _snapshot_ids(snapshot):
    yield from _collection_ids(snapshot["workspace"])
    edit = snapshot.get("edit") or {}
    gen=snapshot.get("generate") or {}
    for item in [edit.get("source"),edit.get("mask"),*(edit.get("refs") or {}).values(),*(gen.get("refs") or {}).values()]:
        if item not in (None, ""):
            yield item


def _inventory(db):
    if not db.is_file():
        raise ProjectError("Missing project database.")
    from contextlib import closing
    with closing(_read_db(db)) as conn:
        from project_schema import inspect_schema
        inspect_schema(conn,expected_version=conn.execute("PRAGMA user_version").fetchone()[0] if conn.execute("PRAGMA user_version").fetchone()[0]==3 else None)
        if (conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok"
                or conn.execute("PRAGMA foreign_key_check").fetchone()):
            raise ProjectError("Project database integrity check failed.")
        verify_project_formats(conn)
        assets = dict(conn.execute("SELECT id,bytes FROM assets"))
        if any(not BLOB_ID.fullmatch(aid) for aid in assets):
            raise ProjectError("Invalid asset ID.")
        media = set()
        if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' "
                        "AND name='studio_workspace_revisions'").fetchone():
            for project, revision, raw in conn.execute(
                    "SELECT project_id,revision,snapshot FROM studio_workspace_revisions"):
                try:
                    for item in _snapshot_ids(json.loads(raw)):
                        if not isinstance(item, str) or not MEDIA_ID.fullmatch(item):
                            raise ValueError("Invalid media ID.")
                        media.add(item)
                except (ValueError, TypeError, KeyError, AttributeError, RecursionError) as exc:
                    raise ProjectError(f"Invalid workspace snapshot in project {project}, revision {revision}.") from exc
        return assets, media


def _media_relative(name):
    # Pack all workspace input aliases in the verified, self-contained store.
    return Path("workspace-media") / "inputs" / name


def _check_media(path, name):
    if not path.is_file():
        raise ProjectError("Missing workspace media: " + name)
    return {"bytes": path.stat().st_size, "sha256": digest(path)}


def verify_v3(root):
    root = Path(root)
    db = root / "projects.sqlite3"
    assets, media = _inventory(db)
    for aid, size in assets.items():
        path = root / "assets" / (aid + ".png")
        if not path.is_file() or path.stat().st_size != size or digest(path) != aid:
            raise ProjectError("Missing or corrupt asset: " + aid)

    manifest_path = root / MANIFEST
    if manifest_path.is_file():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            if (manifest["version"] != 1 or manifest["scope"] != "project-store"
                    or manifest["database_sha256"] != digest(db)
                    or set(manifest["workspace_media"]) != media):
                raise ValueError("Manifest does not match the project database.")
            for name in sorted(media):
                path = root / _media_relative(name)
                # A shadowing file would take precedence in the restored app.
                if (root / "workspace-media" / "masks" / name).exists():
                    raise ValueError("Unexpected shadowing media.")
                if _check_media(path, name) != manifest["workspace_media"][name]:
                    raise ProjectError("Corrupt workspace media: " + name)
        except (ValueError, TypeError, KeyError, AttributeError) as exc:
            raise ProjectError("Backup manifest is invalid or does not match the database.") from exc
    elif media:
        raise ProjectError("Backup has workspace media references but no verification manifest. "
                           "Make a new backup from the original project store.")
    return len(assets) + len(media)


def _live_media(source, name):
    for directory in ("masks", "inputs"):
        path = source / "workspace-media" / directory / name
        if path.is_file():
            return path
    if source.name.lower() == "projects":
        return input_path(source.parent / "uploads", name)
    return source / _media_relative(name)


def _copy_v3(source, dest, *, restoring):
    from contextlib import closing
    source, dest = Path(source).resolve(), Path(dest).resolve()
    if dest.exists() or dest == source or source in dest.parents:
        raise ProjectError("Choose a new backup directory outside the source.")
    db = source / "projects.sqlite3"
    if not db.is_file():
        raise ProjectError("Source database missing.")
    # Reject unsupported versions before creating a destination/staging copy.
    from project_schema import inspect_schema
    with closing(_read_db(db)) as source_db:
        inspect_schema(source_db,expected_version=3)
    dest.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix=".fibo-backup-", dir=dest.parent))
    try:
        guard = _read_db(db) if restoring else sqlite3.connect(db, timeout=15)
        with closing(guard):
            if restoring:
                verify_v3(source)
            else:
                guard.execute("BEGIN IMMEDIATE")
            stage_db = stage / "projects.sqlite3"
            with closing(_read_db(db)) as src, closing(sqlite3.connect(stage_db)) as dst:
                inspect_schema(src,expected_version=3)
                src.backup(dst)
                dst.execute("PRAGMA journal_mode=DELETE")
            assets, media = _inventory(stage_db)
            (stage / "assets").mkdir()
            for aid in sorted(assets):
                name = aid + ".png"
                shutil.copy2(source / "assets" / name, stage / "assets" / name)

            copied = {}
            for name in sorted(media):
                relative = _media_relative(name)
                original = source / relative if restoring else _live_media(source, name)
                fingerprint = _check_media(original, name)
                target = stage / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(original, target)
                if _check_media(target, name) != fingerprint:
                    raise ProjectError("Workspace media changed during backup: " + name)
                copied[name] = fingerprint

            manifest = {"version": 1, "scope": "project-store", "database_sha256": digest(stage_db),
                        "workspace_media": copied}
            (stage / MANIFEST).write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
            count = verify_v3(stage)
            if restoring:
                # Detect media/database changes while copying an archive.
                existing = source / MANIFEST
                if existing.is_file() and manifest != json.loads(existing.read_text(encoding="utf-8")):
                    # SQLite online backup can legitimately rewrite DB header fields.
                    prior = json.loads(existing.read_text(encoding="utf-8"))
                    if prior["workspace_media"] != copied or prior["database_sha256"] != digest(db):
                        raise ProjectError("Backup changed during restore.")
                verify_v3(source)
            if dest.exists():
                raise ProjectError("Destination already exists.")
            stage.rename(dest)
            return count
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def _version(root):
    from contextlib import closing
    with closing(_read_db(Path(root)/"projects.sqlite3")) as c:return c.execute("PRAGMA user_version").fetchone()[0]


def _project_objects(c,assets,media):
    keys=set();objects={}
    for aid,size in assets.items():
        row=c.execute("SELECT size,state FROM media_objects WHERE digest=?",(aid,)).fetchone()
        if row!=(size,"ready"):raise ProjectError("Missing canonical legacy asset: "+aid)
        keys.add(("legacy",aid));objects[aid]=size
    for name in media:
        rows=c.execute("""SELECT a.namespace,o.digest,o.size FROM media_aliases a JOIN media_objects o USING(digest)
            WHERE a.alias=? AND a.namespace IN ('input','mask','upload') AND o.state='ready'""",(name,)).fetchall()
        if not rows or len({r[1] for r in rows})!=1:raise ProjectError("Missing or conflicting canonical workspace media: "+name)
        for ns,d,size in rows:keys.add((ns,name));objects[d]=size
    return keys,objects


def verify_v4(root):
    from media_catalog import object_path,verify_object
    from contextlib import closing
    root=Path(root);db=root/"projects.sqlite3";assets,media=_inventory(db)
    with closing(_read_db(db)) as c:
        keys,objects=_project_objects(c,assets,media)
        registered=dict(c.execute("SELECT digest,size FROM media_objects"))
        aliases=set(c.execute("SELECT namespace,alias FROM media_aliases"))
        if (root/MANIFEST).is_file() and (registered!=objects or aliases!=keys):raise ProjectError("Backup contains unexpected media ownership.")
    if not (root/MANIFEST).is_file():
        if media:raise ProjectError("Backup has workspace media references but no verification manifest.")
        for d,size in objects.items():verify_object(object_path(root/"media-objects",d),d,size)
        return len(assets)
    try:
        m=json.loads((root/MANIFEST).read_text(encoding="utf-8"))
        expected={"version":2,"scope":"project-store","database_sha256":digest(db),"media_objects":objects}
        if m!=expected:raise ValueError("Backup manifest mismatch.")
        for d,size in objects.items():verify_object(object_path(root/"media-objects",d),d,size)
    except (OSError,ValueError,TypeError,KeyError) as exc:raise ProjectError("Backup verification manifest missing or canonical media corrupt.") from exc
    return len(assets)+len(media)


def verify(root):
    return verify_v3(root) if _version(root)==3 else verify_v4(root)


def _copy_v4(source,dest,*,restoring):
    from contextlib import closing
    from media_catalog import MediaCatalog,object_path,copy_verified,reserve_reference
    import uuid
    source,dest=Path(source).resolve(),Path(dest).resolve()
    if dest.exists() or dest==source or source in dest.parents:raise ProjectError("Choose a new backup directory outside the source.")
    db=source/"projects.sqlite3";assets,media=_inventory(db)
    if restoring:
        if not (source/MANIFEST).is_file():raise ProjectError("Backup has no verification manifest.")
        verify_v4(source)
    dest.parent.mkdir(parents=True,exist_ok=True)
    stage=Path(tempfile.mkdtemp(prefix=".fibo-backup-",dir=dest.parent))
    cat=MediaCatalog(db);pin=uuid.uuid4().hex;pinned=False
    try:
        stage_db=stage/"projects.sqlite3"
        # Reserve writer only while snapshotting metadata and registering pins;
        # copying immutable image bytes proceeds outside the writer.
        if restoring:
            with closing(_read_db(db)) as src,closing(sqlite3.connect(stage_db)) as dst:
                src.backup(dst);dst.execute("PRAGMA journal_mode=DELETE")
        else:
            with cat.lock,cat.connection(True) as guard:
                with closing(_read_db(db)) as src,closing(sqlite3.connect(stage_db)) as dst:
                    src.backup(dst);dst.execute("PRAGMA journal_mode=DELETE")
                assets,media=_inventory(stage_db)
                keys,objects=_project_objects(guard,assets,media)
                for d in objects:reserve_reference(guard,"backup_reader",pin,d,d)
            pinned=True
        assets,media=_inventory(stage_db)
        with closing(sqlite3.connect(stage_db)) as c:
            c.execute("PRAGMA foreign_keys=ON")
            keys,objects=_project_objects(c,assets,media)
            c.execute("DELETE FROM media_pending")
            c.execute("DELETE FROM media_references WHERE owner_kind NOT IN ('project_revision','legacy_project','backup_retained')")
            for ns,alias in c.execute("SELECT namespace,alias FROM media_aliases").fetchall():
                if (ns,alias) not in keys:c.execute("DELETE FROM media_aliases WHERE namespace=? AND alias=?",(ns,alias))
            for (d,) in c.execute("SELECT digest FROM media_objects").fetchall():
                if d not in objects:
                    c.execute("DELETE FROM media_references WHERE digest=?",(d,))
                    c.execute("DELETE FROM media_objects WHERE digest=?",(d,))
                elif not c.execute("SELECT 1 FROM media_references WHERE digest=?",(d,)).fetchone():reserve_reference(c,"backup_retained","project-store",d,d)
            c.commit()
        for d,size in sorted(objects.items()):
            src=object_path(source/"media-objects",d)
            from media_catalog import verify_object
            try:verify_object(src,d,size);copy_verified(src,object_path(stage/"media-objects",d),d)
            except (OSError,ValueError) as exc:raise ProjectError("Missing workspace media or corrupt asset: "+d) from exc
        m={"version":2,"scope":"project-store","database_sha256":digest(stage_db),"media_objects":objects}
        (stage/MANIFEST).write_text(json.dumps(m,indent=2,sort_keys=True)+"\n",encoding="utf-8")
        count=verify_v4(stage)
        if restoring:verify_v4(source)
        if dest.exists():raise ProjectError("Destination already exists.")
        stage.rename(dest);return count
    finally:
        if pinned:cat.release_owner("backup_reader",pin)
        if stage.exists():shutil.rmtree(stage)


def _copy(source,dest,*,restoring):
    if _version(source)==3:return _copy_v3(source,dest,restoring=restoring)
    return _copy_v4(source,dest,restoring=restoring)


def backup(source, dest):
    return _copy(source, dest, restoring=False)


def restore(source, dest):
    return _copy(source, dest, restoring=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=["backup", "restore", "verify"])
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path, nargs="?")
    args = parser.parse_args()
    if args.operation != "verify" and args.destination is None:
        parser.error("Destination required.")
    try:
        if args.operation == "verify":
            print(f"Verified {verify(args.source)} project media files")
        else:
            operation = backup if args.operation == "backup" else restore
            print(f"{args.operation} complete: {operation(args.source, args.destination)} project media files")
    except (ProjectError, OSError, sqlite3.Error) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
