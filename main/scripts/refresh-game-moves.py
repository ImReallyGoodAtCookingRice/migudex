"""Prasant Baral | Build MIGUDEX's offline version-group learnsets."""
import csv
import gzip
import hashlib
import io
import json
import os
import tempfile
import unicodedata
import urllib.request
from collections import defaultdict
from pathlib import Path

REVISION = '6ea97b5641faa12e090866e8144ae8f57764fc64'
SOURCE = f'https://raw.githubusercontent.com/PokeAPI/pokeapi/{REVISION}/data/v2/csv'
DEST = Path(__file__).resolve().parents[1] / 'competitive-data'


def move_key(name):
    text = unicodedata.normalize('NFKD', name).lower()
    return ''.join(c for c in text if c.isascii() and c.isalnum())


def build():
    checksums = {}

    def rows(table):
        with urllib.request.urlopen(f'{SOURCE}/{table}.csv', timeout=60) as response:
            raw = response.read()
        checksums[table + '.csv'] = hashlib.sha256(raw).hexdigest()
        return csv.DictReader(io.StringIO(raw.decode('utf-8-sig'), newline=''))

    groups = {int(r['id']): r['identifier'] for r in rows('version_groups')}
    aliases = {r['identifier']: groups[int(r['version_group_id'])] for r in rows('versions')}
    methods = {int(r['id']): r['identifier'] for r in rows('pokemon_move_methods')}
    defaults = {int(r['id']): int(r['species_id']) for r in rows('pokemon') if r['is_default'] == '1'}
    slugs = {int(r['id']): r['identifier'] for r in rows('moves')}
    names = {int(r['move_id']): r['name'] for r in rows('move_names') if r['local_language_id'] == '9'}
    move_ids = {move_key(slug): mid for mid, slug in slugs.items()}
    move_ids.update({move_key(name): mid for mid, name in names.items()})
    entries = defaultdict(lambda: defaultdict(set))
    for r in rows('pokemon_moves'):
        species = defaults.get(int(r['pokemon_id']))
        if species is None:
            continue
        move = int(r['move_id'])
        method = int(r['pokemon_move_method_id'])
        level = int(r['level']) if method == 1 else None
        entries[int(r['version_group_id'])][species].add((move, method, level))

    DEST.mkdir(exist_ok=True)
    manifest = {
        'schema': 1, 'revision': REVISION,
        'source': f'https://github.com/PokeAPI/pokeapi/tree/{REVISION}/data/v2/csv',
        'inputSHA256': checksums, 'defaultSpecies': sorted(defaults.values()),
        'versions': aliases, 'groups': {}, 'moveIds': move_ids,
        'moveNames': {mid: names.get(mid, slug) for mid, slug in slugs.items()},
        'methods': methods,
    }
    with tempfile.TemporaryDirectory(dir=DEST) as stage:
        stage = Path(stage)
        for gid, slug in groups.items():
            data = {species: sorted(records) for species, records in sorted(entries[gid].items())}
            raw = json.dumps(data, separators=(',', ':')).encode('ascii')
            payload = gzip.compress(raw, compresslevel=9, mtime=0)
            digest = hashlib.sha256(payload).hexdigest()
            filename = f'game-moves-{slug}-{digest[:12]}.json.gz'
            (stage / filename).write_bytes(payload)
            manifest['groups'][slug] = {
                'file': filename, 'sha256': digest, 'species': len(data),
                'records': sum(len(records) for records in data.values()),
            }
        metadata = 'game-moves.json'
        (stage / metadata).write_text(json.dumps(manifest, separators=(',', ':')) + '\n', encoding='utf-8')
        # Switch the index only after every group is readable.
        for group in manifest['groups'].values():
            os.replace(stage / group['file'], DEST / group['file'])
        os.replace(stage / metadata, DEST / metadata)
    print(f'Indexed {sum(g["records"] for g in manifest["groups"].values()):,} learn methods across {len(groups)} version groups.')


if __name__ == '__main__':
    build()
