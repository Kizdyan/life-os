import unittest
import importlib.util
import tempfile
from pathlib import Path
from unittest.mock import Mock
from PIL import Image, ImageDraw


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name+'.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class StudyTest(unittest.TestCase):
    def test_pixel_guard(self):
        check = load('persona-proof-pixels').check
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name, step in [('control', 20), ('collapsed', 6)]:
                im = Image.new("RGB", (1080, 1350), "white")
                pen = ImageDraw.Draw(im)
                for x in range(10, 10+step*7, step):
                    pen.rectangle((x, 20, x+8, 60), fill="black")
                im.save(root/(name+'.png'))
            box = [0, 0, 170, 90]
            job = dict(control={"file":"control.png"}, candidate={"file":"collapsed.png"},
                       lines=[dict(text="control", control=box, candidate=box)])
            self.assertIn("HORIZONTAL_COLLAPSE",check(root,job)["flags"])
            job["candidate"]=job["control"]
            self.assertEqual(check(root,job)["status"], "VISUAL_REVIEW_REQUIRED")
            job["roles"]=[dict(role="background",hex="#112244",minShare=.4,box=box)]
            self.assertIn("ROLE_MISSING:background",check(root,job)["flags"])

    def test_probe_does_not_store_text(self):
        comp, node, text, spacing = Mock(), Mock(), Mock(), Mock()
        comp.CurrentTime = 3
        comp.GetToolList.return_value = {1:node}
        node.GetAttrs.return_value = {"TOOLS_RegID":"TextPlus"}
        text.GetAttrs.return_value = {"INPS_ID":"StyledText"}
        spacing.GetAttrs.return_value = {"INPS_ID":"CharacterSpacing"}
        node.GetInputList.return_value = {1:text, 2:spacing}
        node.GetInput.side_effect = ["private title", .9]
        report = load('persona-fusion-inspect').snapshot(comp)
        self.assertNotIn("private title",str(report))
        self.assertEqual(report["nodes"][0]["values"]["CharacterSpacing"],.9)
        node.SetInput.assert_not_called()


if __name__ == '__main__':
    unittest.main()
