import io
import json
import runpy
import unittest
from pathlib import Path

reader = runpy.run_path(str(Path(__file__).with_name('read-electron-profile.py')))


class ProfileJsonTest(unittest.TestCase):
    def test_preserves_numbered_button_colors_from_v8(self):
        # node:v8 serialize({buttonColors: {1: '#b92152', 2: '#1959cd', P: '#ffffff'}})
        serialized = bytes.fromhex(
            'ff0f6f220c627574746f6e436f6c6f72736f4902220723623932313532'
            '49042207233139353963642201502207236666666666667b037b01'
        )
        value = reader['Deserializer'](io.BytesIO(serialized), None).read()
        self.assertEqual(json.loads(reader['encode'](value)), {
            'buttonColors': {'1': '#b92152', '2': '#1959cd', 'P': '#ffffff'},
        })

    def test_rejects_duplicate_normalized_keys(self):
        for first in ('first', reader['Deserializer'].Undefined):
            with self.subTest(first=first):
                with self.assertRaisesRegex(ValueError, 'duplicate property keys'):
                    reader['encode']({1: first, '1': 'second'})

    def test_rejects_unsupported_key_types(self):
        for key in (-1, 2**32 - 1, False, 1.5):
            with self.subTest(key=key):
                with self.assertRaisesRegex(ValueError, 'unsupported key'):
                    reader['encode']({key: 'color'})
