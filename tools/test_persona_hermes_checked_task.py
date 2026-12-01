"""Tests for the checked-file adapter only; no model, Hermes import or network."""
import importlib.util, pathlib, tempfile, hashlib, unittest
spec=importlib.util.spec_from_file_location('checked',pathlib.Path(__file__).with_name('persona_hermes_checked_task.py'))
class CheckedFilesTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=pathlib.Path(self.tmp.name)
  self.raw=b'{"error":"No actual editorial sources available: fetch failed"}'
  (self.root/'input.json').write_bytes(self.raw)
 def tearDown(self): self.tmp.cleanup()
 def files(self):
  module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  return module.CheckedJobFiles(self.root,hashlib.sha256(self.raw).hexdigest())
 def test_actual_read_and_immutable_saved_result_survive_reopening(self):
  f=self.files();self.assertIn('fetch failed',f.read_input());text='Observed failure: fetch failed. The evidence does not establish a model failure. Check source transport separately; no publication is approved.'
  receipt=f.save_result(text);self.assertEqual(receipt['sha256'],hashlib.sha256(text.encode()).hexdigest());self.assertEqual(self.files().verify_result()['sha256'],receipt['sha256'])
  with self.assertRaises(FileExistsError):f.save_result(text+' changed')
  (self.root/'result.md').unlink();(self.root/'result-evidence.json').rename(self.root/'result-evidence.pending.json');self.files().verify_result();self.assertEqual((self.root/'result.md').read_text(encoding='utf-8'),text)
 def test_changed_input_or_empty_output_never_becomes_a_result(self):
  f=self.files();(self.root/'input.json').write_text('tampered')
  with self.assertRaises(ValueError):f.read_input()
  with self.assertRaises(ValueError):f.save_result('short')
 def test_output_budget_is_bounded_and_old_jobs_keep_their_limit(self):
  module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  self.assertEqual(module.output_tokens({}),512)
  self.assertEqual(module.output_tokens({'maxOutputTokens':2048}),2048)
  for n in [True,0,2049,'2048']:
   with self.assertRaises(ValueError):module.output_tokens({'maxOutputTokens':n})
 def test_retried_attempts_preserve_the_first_receipt_without_masking_original_error(self):
  module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
  first=module.record_attempt(self.root,{'elapsedSeconds':1,'savedResultExists':False})
  original=first.read_bytes()
  second=module.record_attempt(self.root,{'elapsedSeconds':2,'savedResultExists':True})
  self.assertNotEqual(first,second);self.assertEqual(first.read_bytes(),original)
  self.assertIn('true',second.read_text(encoding='utf-8'))
if __name__=='__main__':unittest.main()


