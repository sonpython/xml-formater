#!/usr/bin/env python3
"""Deterministically generates large XML samples for performance testing.
Usage: python3 generate-large-xml.py <target-megabytes> <output-file>
"""
import pathlib
import sys


def generate(target_mb: int, out_path: str):
    target = target_mb * 1024 * 1024
    parts = ['<?xml version="1.0" encoding="UTF-8"?>\n<inventory>\n']
    size = len(parts[0])
    i = 0
    while size < target:
        item = (
            f'  <product sku="SKU-{i:07d}" warehouse="W{i % 9}">\n'
            f'    <name>Product number {i}</name>\n'
            f'    <price currency="USD">{(i % 900) + 0.99:.2f}</price>\n'
            f'    <stock>{i % 500}</stock>\n'
            f'    <tags><tag>alpha</tag><tag>beta-{i % 50}</tag></tags>\n'
            f'  </product>\n'
        )
        parts.append(item)
        size += len(item)
        i += 1
    parts.append("</inventory>\n")
    pathlib.Path(out_path).write_text("".join(parts), encoding="utf-8")
    print(f"wrote {out_path}: {size} bytes, {i} products")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    generate(int(sys.argv[1]), sys.argv[2])
