"""Rate each word Common or Rare, for the Common / Rare / All words buttons.

Rare means a word even native speakers seldom hear, like ADAGE. Common
is everything else, like APPLE. Two sources:

  - How common a word is across books, news, Wikipedia, the web and
    subtitles together, from the wordfreq package (Zipf scale: 7 = "the",
    1 = very rare). Rarer than RARE_ZIPF is rare.
  - English only: the CEFR level learners meet a word at, from the CEFR-J
    Vocabulary Profile (A1-B2) and the Octanove Vocabulary Profile (C1-C2).
    Words learners meet early (A1-B1) are always common.

Only English is rated for now (LANGUAGES below). The other languages'
lists still have names among their rarest words, which a rating by
rarity would push into Rare; until those are cleaned up, build-words.js
makes their rarest third Rare, by how often words appear in subtitles.

Words rarer than OBSCURE_ZIPF are too obscure to be fair answers; they stay
valid guesses.

Writes difficulty/<lang>.txt, one "WORD level zipf" line per word, which
build-words.js and the bot read. You only need to run this when the raw
lists or the themes change:

    pip install wordfreq
    DATA=<folder> python tools/rate-difficulty.py
    npm run build-words

where <folder> holds the two CSV files from
github.com/openlanguageprofiles/olp-en-cefrj:
    cefrj-vocabulary-profile-1.5.csv
    octanove-vocabulary-profile-c1c2-1.0.csv

CEFR-J Vocabulary Profile: Tono Laboratory, Tokyo University of Foreign
Studies (free for research and commercial use, with this citation).
Octanove Vocabulary Profile C1/C2: Octanove Labs, CC BY-SA 4.0.
"""
import csv
import glob
import os
import re

from wordfreq import zipf_frequency

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get('DATA', '.')

ALPHABETS = {
    'en': re.compile(r'^[A-Z]{5}$'),
    'ru': re.compile(r'^[А-Я]{5}$'),
    'uk': re.compile(r'^[АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ]{5}$'),
    'de': re.compile(r'^[A-ZÄÖÜ]{5}$'),
}

CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
ALWAYS_COMMON = {'A1', 'A2', 'B1'}

# Rarer than this is rare (ADAGE is 2.95, APPLE 4.76).
RARE_ZIPF = 3.1
# Rarer than this is not a fair answer, unless learners meet it.
OBSCURE_ZIPF = 2.0


def cefr_levels():
    """{WORD: 'A1' ... 'C2'}, the easiest level a word has."""
    order = CEFR_LEVELS
    best = {}
    for name in ('cefrj-vocabulary-profile-1.5.csv', 'octanove-vocabulary-profile-c1c2-1.0.csv'):
        with open(os.path.join(DATA, name), encoding='utf8') as f:
            for row in csv.DictReader(f):
                level = row['CEFR']
                if level not in CEFR_LEVELS:
                    continue
                for word in row['headword'].split('/'):
                    word = word.strip().upper()
                    if word not in best or order.index(level) < order.index(best[word]):
                        best[word] = level
    return best


def candidates(lang):
    """Every word the game could use: the raw list and the theme lists."""
    words = []
    with open(os.path.join(ROOT, 'raw', f'{lang}_50k.txt'), encoding='utf8') as f:
        for line in f:
            word = line.split(' ')[0].strip().upper()
            if lang == 'ru':
                word = word.replace('Ё', 'Е')
            words.append(word)
    for file in sorted(glob.glob(os.path.join(ROOT, 'themes', lang, '*.txt'))):
        with open(file, encoding='utf8') as f:
            words += [line.strip().upper() for line in f]
    seen = set()
    return [w for w in words if ALPHABETS[lang].match(w) and not (w in seen or seen.add(w))]


# The languages to rate. The code also handles ru, uk and de.
LANGUAGES = ['en']


def main():
    cefr = cefr_levels()
    for lang in LANGUAGES:
        lines = []
        for word in candidates(lang):
            zipf = zipf_frequency(word.lower(), lang)
            learner = cefr.get(word) if lang == 'en' else None
            if zipf < OBSCURE_ZIPF and not learner:
                level = 'obscure'
            elif zipf < RARE_ZIPF and learner not in ALWAYS_COMMON:
                level = 'rare'
            else:
                level = 'common'
            lines.append(f'{word} {level} {zipf:.2f}')
        with open(os.path.join(ROOT, 'difficulty', f'{lang}.txt'), 'w', encoding='utf8') as f:
            f.write('\n'.join(lines) + '\n')
        print(f'{lang}: {len(lines)} words rated')


if __name__ == '__main__':
    main()
