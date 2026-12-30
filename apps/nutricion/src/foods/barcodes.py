from __future__ import annotations


SUPPORTED_BARCODE_LENGTHS = frozenset({8, 12, 13})


def _gtin_check_digit(body: str) -> int:
    total = sum(int(digit) * (3 if index % 2 == 0 else 1) for index, digit in enumerate(reversed(body)))
    return (-total) % 10


def _expand_upc_e(value: str) -> str | None:
    if len(value) != 8 or value[0] not in {"0", "1"}:
        return None
    number_system, payload, check_digit = value[0], value[1:7], value[7]
    last = payload[-1]
    if last in "012":
        body = number_system + payload[:2] + last + "0000" + payload[2:5]
    elif last == "3":
        body = number_system + payload[:3] + "00000" + payload[3:5]
    elif last == "4":
        body = number_system + payload[:4] + "00000" + payload[4]
    else:
        body = number_system + payload[:5] + "0000" + last
    return body + check_digit


def is_supported_barcode(value: str) -> bool:
    if not value.isascii() or not value.isdigit() or len(value) not in SUPPORTED_BARCODE_LENGTHS:
        return False
    if _gtin_check_digit(value[:-1]) == int(value[-1]):
        return True
    expanded = _expand_upc_e(value)
    return bool(expanded and _gtin_check_digit(expanded[:-1]) == int(expanded[-1]))


def validate_barcode(value: str) -> str:
    cleaned = value.strip()
    if not is_supported_barcode(cleaned):
        raise ValueError("Barcode must be a valid EAN-8, EAN-13, UPC-A or UPC-E code.")
    return cleaned
