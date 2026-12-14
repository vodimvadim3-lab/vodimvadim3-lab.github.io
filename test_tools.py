import unittest
from tools import catalog, words


class Tests(unittest.TestCase):
    def test_duplicates(self):
        self.assertEqual(catalog("Кофе; 10\nкофе; 2,35\nКофе; 4"),
                         [{"name": "Кофе", "price": "2.35"}])

    def test_empty(self):
        self.assertEqual(catalog("  "), [])
        self.assertEqual(words(".."), {})

    def test_invalid(self):
        for line in [";1", "x;-5", "x;NaN", "x;1.234", "x"]:
            with self.assertRaisesRegex(ValueError, "2"):
                catalog("a;0\n" + line)

    def test_frequency(self):
        self.assertEqual(words("Ёж, ЁЖ! cat"), {"ёж": 2, "cat": 1})
        self.assertEqual(len(words(" ".join(map(str, range(16))))), 10)
