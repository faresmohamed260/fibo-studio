"""Frontend release acceptance tests. Never targets installed application or live data."""
import hashlib,json,os,re,shutil,subprocess,sys,tempfile,unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
WEB=ROOT/'studio-source'/'web'
BUILD=ROOT/'tools'/'build_web.py'
BASE_MODULE='studio-app.2e0693e6f0ff8dffc924cced2f1afcb06f298350a1428b8d8fc3a69316fcfaca.mjs'
BASE_HTML='000c6e358ebbf9c0d3140f8bcd212ab10a832143519962f2e8c540f8c4fe7029'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def run(*argv,cwd=ROOT):return subprocess.run([sys.executable,*map(str,argv)],cwd=cwd,capture_output=True,text=True,timeout=120,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
def files(p):return {f.relative_to(p).as_posix():sha(f) for f in p.rglob('*') if f.is_file()}
def read_manifest(p):return json.loads((p/'release.json').read_text())
def write_manifest(p,m):(p/'release.json').write_text(json.dumps(m,sort_keys=True,indent=2)+'\n',encoding='utf-8',newline='\n')

class SourceQA(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory(prefix='frontend-source-qa-');self.addCleanup(self.t.cleanup);self.tmp=Path(self.t.name)
    def candidate(self):
        return shutil.copytree(WEB,self.tmp/'web')
    def cli(self,*args,expected=0):
        if not BUILD.is_file():self.skipTest('canonical frontend build tool missing; source presence test fails')
        p=run(BUILD,*args)
        self.assertEqual(p.returncode==0,expected==0,p.stdout+p.stderr)
        return p
    def test_01_current_web_manifest_integrity(self):
        m=read_manifest(WEB); self.assertEqual(m['schema'],1)
        self.assertEqual(m['entry'],'studio.html')
        self.assertEqual(set(files(WEB)),set(m['files'])|{'release.json'})
        for name,digest in m['files'].items():self.assertEqual(sha(WEB/name),digest,name)
        self.assertEqual(m['module'],'studio-app.'+m['files'][m['module']]+'.mjs')
        self.assertEqual((WEB/m['entry']).read_bytes().count(('<script type="module" src="/'+m['module']+'"></script>').encode()),1)
    def test_02_canonical_sources_and_builder_exist(self):
        for rel in ('frontend/editor-ownership.js.part','frontend/bootstrap.js.part','frontend/vendor/react-and-components.js.part','frontend/studio.js.part','frontend/studio.html','tools/build_web.py'):
            with self.subTest(rel=rel):self.assertTrue((ROOT/rel).is_file(),rel)
    def test_03_clean_build_matches_release(self):
        a=self.tmp/'a';self.cli('build',a);self.assertEqual(files(a),files(WEB))
    def test_04_independent_builds_identical(self):
        a,b=self.tmp/'a',self.tmp/'b';self.cli('build',a);self.cli('build',b);self.assertEqual(files(a),files(b))
    def test_05_verify_source_accepts_current(self):
        self.cli('verify-source',WEB)
    def test_06_reject_missing_file(self):
        c=self.candidate();(c/read_manifest(c)['module']).unlink();self.cli('verify-source',c,expected=1)
    def test_07_reject_raw_modified_html(self):
        c=self.candidate();p=c/'studio.html';p.write_bytes(p.read_bytes()+b'<!--unreviewed-->');self.cli('verify-source',c,expected=1)
    def test_08_reject_rehashed_html(self):
        c=self.candidate();m=read_manifest(c);p=c/'studio.html';p.write_bytes(p.read_bytes()+b'<!--unreviewed-->');m['files']['studio.html']=sha(p);write_manifest(c,m);self.cli('verify-source',c,expected=1)
    def test_09_reject_self_consistent_js_substitution(self):
        c=self.candidate();m=read_manifest(c);old=m['module'];p=c/old;p.write_bytes(p.read_bytes()+b'\n/* unreviewed */\n');digest=sha(p);new='studio-app.'+digest+'.mjs';p.rename(c/new)
        h=c/'studio.html';h.write_bytes(h.read_bytes().replace(old.encode(),new.encode()));del m['files'][old];m['files'][new]=digest;m['files']['studio.html']=sha(h);m['module']=new;write_manifest(c,m)
        self.cli('verify-source',c,expected=1)
    def test_10_reject_unmanifested_candidate_file(self):
        c=self.candidate();(c/'stale.mjs').write_text('/* stale */');self.cli('verify-source',c,expected=1)
    def test_11_reject_traversal_manifest(self):
        c=self.candidate();m=read_manifest(c);m['files']['../outside.txt']='0'*64;write_manifest(c,m);self.cli('verify-source',c,expected=1)
    def test_12_reject_html_entry_mismatch(self):
        c=self.candidate();m=read_manifest(c);h=c/'studio.html';h.write_bytes(h.read_bytes().replace(m['module'].encode(),b'studio-app.'+b'0'*64+b'.mjs'));m['files']['studio.html']=sha(h);write_manifest(c,m);self.cli('verify-source',c,expected=1)
    def test_13_release_gate_rejects_rehashed_drift_without_rewriting_pins(self):
        copy=self.tmp/'release';copy.mkdir()
        for d in ('studio-source','tools','frontend'):
            if (ROOT/d).exists():shutil.copytree(ROOT/d,copy/d)
        for n in ('app-files.json','release-manifest.json'):shutil.copy2(ROOT/n,copy/n)
        before={n:sha(copy/n) for n in ('app-files.json','release-manifest.json')}
        c=copy/'studio-source'/'web';m=read_manifest(c);h=c/'studio.html';h.write_bytes(h.read_bytes()+b'<!--unauthorized artifact edit-->');m['files']['studio.html']=sha(h);write_manifest(c,m)
        release=json.loads((copy/'release-manifest.json').read_text())['studio']
        p=run(copy/'tools'/'refresh_release_manifest.py','--source-revision',release['source_revision'],'--source-archive-sha256',release['source_archive_sha256'],'--worker-failure-source-revision',release['worker_failure_source_revision'],cwd=copy)
        self.assertNotEqual(p.returncode,0,'Release manifest refreshed modified artifact: '+p.stdout+p.stderr)
        self.assertEqual(before,{n:sha(copy/n) for n in before},'Rejected release rewrote pins')
    def test_14_browser_gate_inputs_present(self):
        for rel in ('tools/qa-web-visual.cjs','tests/visual/fixtures/studio-bicycle.jpg','tests/visual/web'):
            self.assertTrue((ROOT/rel).exists(),rel)
if __name__=='__main__':unittest.main(verbosity=2)

