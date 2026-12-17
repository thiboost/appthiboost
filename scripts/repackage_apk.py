#!/usr/bin/env python3
"""
ThiBoost NP APK Repackager & Signer
Patches the embedded WebView URL from 'https://ai.studio' to the production ThiBoost application,
recomputes Dalvik DEX Adler32 + SHA1 checksums, regenerates Android v1 signature (META-INF),
and packages the final production APK.
"""

import os
import sys
import struct
import hashlib
import zlib
import base64
import subprocess
import zipfile
import shutil

TARGET_URL = os.environ.get(
    'TARGET_APP_URL',
    'https://ais-dev-wwyyq5stjijvxb3swumvjp-354000600251.europe-west2.run.app'
).encode('utf-8')

APK_PATH = 'public/downloads/thiboost-app.apk'
WORK_DIR = '/tmp/apk_repackage'

def patch_classes_dex(dex_bytes: bytes, new_url: bytes) -> bytes:
    old_str = b'https://ai.studio'
    old_item = bytes([len(old_str)]) + old_str + b'\x00'
    new_item = bytes([len(new_url)]) + new_url + b'\x00'

    pos = dex_bytes.find(old_item)
    if pos == -1:
        # Check if already patched
        if new_url in dex_bytes:
            print(f"[DEX] Already patched with URL: {new_url.decode()}")
            return dex_bytes
        raise ValueError(f"Target string {old_str.decode()} not found in DEX")

    delta = len(new_item) - len(old_item)
    print(f"[DEX] Found old URL at offset {pos}. Delta = {delta} bytes.")

    new_dex = bytearray(dex_bytes[:pos] + new_item + dex_bytes[pos + len(old_item):])

    # 1. Update file_size at offset 32
    struct.pack_into('<I', new_dex, 32, len(new_dex))

    # 2. Update data_size at offset 104
    old_data_size = struct.unpack_from('<I', new_dex, 104)[0]
    struct.pack_into('<I', new_dex, 104, old_data_size + delta)

    # 3. Update map_off at offset 52
    old_map_off = struct.unpack_from('<I', new_dex, 52)[0]
    struct.pack_into('<I', new_dex, 52, old_map_off + delta)

    # 4. Known pointer offsets in header / tables that point to data > 2508
    pointer_offsets = [
        # string_ids 45..69
        292, 296, 300, 304, 308, 312, 316, 320, 324, 328, 332, 336, 340, 344, 348, 352, 356, 360, 364, 368, 372, 376, 380, 384, 388,
        # class_defs class_data_off
        1088, 1120,
        # annotations_set_item
        1132, 1136,
        # debug_info_off in code_items
        1148, 1176, 1204, 1228, 1512, 1556
    ]

    for po in pointer_offsets:
        val = struct.unpack_from('<I', new_dex, po)[0]
        struct.pack_into('<I', new_dex, po, val + delta)

    # 5. Update map_list entries
    new_map_off = old_map_off + delta
    map_size = struct.unpack_from('<I', new_dex, new_map_off)[0]
    for i in range(map_size):
        item_off = new_map_off + 4 + i * 12
        type_code, _, count, off = struct.unpack_from('<HHII', new_dex, item_off)
        if off > 2508:
            struct.pack_into('<I', new_dex, item_off + 8, off + delta)

    # 6. Recalculate SHA-1 (bytes 12..32) over new_dex[32:]
    sha1 = hashlib.sha1(new_dex[32:]).digest()
    new_dex[12:32] = sha1

    # 7. Recalculate Adler32 (bytes 8..12) over new_dex[12:]
    adler = zlib.adler32(new_dex[12:]) & 0xffffffff
    struct.pack_into('<I', new_dex, 8, adler)

    return bytes(new_dex)

def repackage_apk():
    os.makedirs(WORK_DIR, exist_ok=True)

    print(f"=== [1/4] Reading existing APK from {APK_PATH} ===")
    entries = {}
    with zipfile.ZipFile(APK_PATH, 'r') as zin:
        for info in zin.infolist():
            if not info.filename.startswith('META-INF/'):
                entries[info.filename] = zin.read(info.filename)

    print(f"Extracted {len(entries)} payload files.")

    print(f"=== [2/4] Patching classes.dex with Target URL: {TARGET_URL.decode()} ===")
    patched_dex = patch_classes_dex(entries['classes.dex'], TARGET_URL)
    entries['classes.dex'] = patched_dex

    print("=== [3/4] Creating Android v1 Signatures (META-INF) ===")
    # 1. MANIFEST.MF
    manifest_lines = [
        "Manifest-Version: 1.0",
        "Created-By: 1.0 (ThiBoost Android Signer)"
    ]
    for name in sorted(entries.keys()):
        digest = base64.b64encode(hashlib.sha256(entries[name]).digest()).decode()
        manifest_lines.append(f"\nName: {name}\nSHA-256-Digest: {digest}")
    
    manifest_bytes = ("\r\n".join(manifest_lines) + "\r\n").encode('utf-8')

    # 2. THIBOOST.SF
    manifest_digest = base64.b64encode(hashlib.sha256(manifest_bytes).digest()).decode()
    sf_lines = [
        "Signature-Version: 1.0",
        "Created-By: 1.0 (ThiBoost Android Signer)",
        f"SHA-256-Digest-Manifest: {manifest_digest}"
    ]
    for name in sorted(entries.keys()):
        # digest of the corresponding block in MANIFEST.MF
        target_block = f"\nName: {name}\nSHA-256-Digest: {base64.b64encode(hashlib.sha256(entries[name]).digest()).decode()}".encode('utf-8')
        block_digest = base64.b64encode(hashlib.sha256(target_block).digest()).decode()
        sf_lines.append(f"\nName: {name}\nSHA-256-Digest: {block_digest}")

    sf_bytes = ("\r\n".join(sf_lines) + "\r\n").encode('utf-8')

    # 3. THIBOOST.RSA (Sign SF with OpenSSL)
    sf_path = os.path.join(WORK_DIR, 'THIBOOST.SF')
    rsa_path = os.path.join(WORK_DIR, 'THIBOOST.RSA')
    key_path = os.path.join(WORK_DIR, 'key.pem')
    cert_path = os.path.join(WORK_DIR, 'cert.pem')

    with open(sf_path, 'wb') as f:
        f.write(sf_bytes)

    if not os.path.exists(key_path) or not os.path.exists(cert_path):
        subprocess.run([
            'openssl', 'req', '-x509', '-newkey', 'rsa:2048',
            '-keyout', key_path, '-out', cert_path,
            '-days', '10000', '-nodes',
            '-subj', '/CN=ThiBoost NP/O=ThiBoost/C=CM'
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    subprocess.run([
        'openssl', 'cms', '-sign',
        '-in', sf_path,
        '-out', rsa_path,
        '-outform', 'DER',
        '-inkey', key_path,
        '-signer', cert_path,
        '-noattr'
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    with open(rsa_path, 'rb') as f:
        rsa_bytes = f.read()

    entries['META-INF/MANIFEST.MF'] = manifest_bytes
    entries['META-INF/THIBOOST.SF'] = sf_bytes
    entries['META-INF/THIBOOST.RSA'] = rsa_bytes

    print(f"=== [4/4] Writing signed APK to {APK_PATH} ===")
    # Write to temp then move
    tmp_apk = os.path.join(WORK_DIR, 'out.apk')
    with zipfile.ZipFile(tmp_apk, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
        # Note: Android expects resources.arsc and classes.dex uncompressed or compressed
        for name, data in entries.items():
            if name.endswith('.png') or name.endswith('.arsc'):
                zout.writestr(name, data, compress_type=zipfile.ZIP_STORED)
            else:
                zout.writestr(name, data, compress_type=zipfile.ZIP_DEFLATED)

    shutil.move(tmp_apk, APK_PATH)
    file_size_kb = os.path.getsize(APK_PATH) / 1024
    print(f"SUCCESS: Production APK ready at {APK_PATH} ({file_size_kb:.1f} KB)")

if __name__ == '__main__':
    repackage_apk()
