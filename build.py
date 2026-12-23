"""Package reviewed static files only, without symlinks or source maps."""
import hashlib, pathlib, shutil, sys
root=pathlib.Path(__file__).resolve().parent
target=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'dist').resolve()
if target.exists():raise SystemExit('Choose an empty, new destination')
items={}
for line in (root/'frontend.sha256').read_text().splitlines():
    digest,name=line.split('  ',1)
    path=root/name
    if not name.startswith('frontend/') or path.resolve()!=path or not path.is_file() or path.suffix not in {'.js','.css','.html','.jpg','.svg','.json','.mp4'}:
        raise SystemExit('Unexpected file '+name)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:raise SystemExit('Review changes to '+name)
    items[name]=path
if set(items)!={str(p.relative_to(root)) for p in (root/'frontend').rglob('*') if p.is_file() or p.is_symlink()}:
    raise SystemExit('Unexpected content. Review and update manifest.')
for name,path in items.items():
    out=target/path.relative_to(root/'frontend')
    out.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(path,out)
print('Packaged',len(items),'files')
