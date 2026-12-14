"""Small data tools. Run python tools.py --help for usage."""
import argparse
import sys
import json
import re
from collections import Counter
from decimal import Decimal
from pathlib import Path


def catalog(text):
    """Keep the lowest price for each product, preserving first spelling."""
    products = {}
    for number, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        name, _, price = line.rpartition(";")
        name, price = name.strip(), price.strip().replace(",", ".")
        if not name or not re.fullmatch(r"[0-9]{1,9}(?:\.[0-9]{1,2})?", price):
            raise ValueError(f"Строка {number} — ожидается название; цена")
        key = name.lower()
        previous = products.get(key, (name, Decimal(price)))
        products[key] = previous[0], min(previous[1], Decimal(price))
    return [{"name": name, "price": f"{price:.2f}"} for name, price in products.values()]


def words(text):
    tokens = re.findall(r"[a-zа-яё0-9]+", text.lower())
    return dict(Counter(tokens).most_common(10))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["catalog", "words"])
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        result = globals()[args.mode](args.file.read_text(encoding="utf-8-sig"))
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, ensure_ascii=False, indent=2))

