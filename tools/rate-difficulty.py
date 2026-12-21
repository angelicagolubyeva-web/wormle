"""Rate how hard each word is, for Easy / Medium / Hard.

Difficulty is about how well people know a word, not how often it shows up
in film subtitles (which is what raw/ counts). Two sources:

  - English: the CEFR level that language learners meet a word at, from the
    CEFR-J Vocabulary Profile (A1-B2) and the Octanove Vocabulary Profile
    (C1-C2). A1-A2 is easy, B1-B2 medium, C1-C2 hard. APPLE is A1.
  - Every word the CEFR lists don't have, and every word in the other
    languages: how common it is across books, news, Wikipedia, the web and
    subtitles together, from the wordfreq package (Zipf scale: 7 = "the",
    1 = very rare).

Only English is rated for now (LANGUAGES below). The other languages'
lists still have names among their rarest words, which a rating by
rarity would push into Hard; until those are cleaned up, build-words.js
cuts them into thirds by how common they are.

Words rarer than RARE_ZIPF are too obscure to be fair answers; they stay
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
import json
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

CEFR_LEVELS = {'A1': 'easy', 'A2': 'easy', 'B1': 'medium', 'B2': 'medium', 'C1': 'hard', 'C2': 'hard'}

# English words with no CEFR level: easy from this Zipf up, medium from
# MEDIUM_ZIPF up, hard below.
EASY_ZIPF = 4.5
MEDIUM_ZIPF = 3.6
# Rarer than this is not a fair answer, in any language.
RARE_ZIPF = 2.0


def cefr_levels():
    """{WORD: 'easy' | 'medium' | 'hard'}, the easiest level a word has."""
    order = list(CEFR_LEVELS)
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
    return {word: CEFR_LEVELS[level] for word, level in best.items()}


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


def zipf_cutoffs(lang):
    """For languages without CEFR lists: Zipf values that cut today's
    answers into thirds, so each level gets about as many words."""
    path = os.path.join(ROOT, 'words', f'{lang}.json')
    with open(path, encoding='utf8') as f:
        lists = json.load(f)
    answers = [w for key in ('easy', 'medium', 'hard') for w in lists.get(key, [])]
    scores = sorted((zipf_frequency(w.lower(), lang) for w in answers), reverse=True)
    scores = [s for s in scores if s >= RARE_ZIPF]
    return scores[len(scores) // 3], scores[2 * len(scores) // 3]


# The languages to rate. The code also handles ru, uk and de.
LANGUAGES = ['en']


def main():
    cefr = cefr_levels()
    for lang in LANGUAGES:
        easy_zipf, medium_zipf = (EASY_ZIPF, MEDIUM_ZIPF) if lang == 'en' else zipf_cutoffs(lang)
        lines = []
        for word in candidates(lang):
            zipf = zipf_frequency(word.lower(), lang)
            if lang == 'en' and word in cefr:
                level = cefr[word]
            elif zipf >= easy_zipf:
                level = 'easy'
            elif zipf >= medium_zipf:
                level = 'medium'
            else:
                level = 'hard'
            if zipf < RARE_ZIPF and not (lang == 'en' and word in cefr):
                level = 'rare'
            lines.append(f'{word} {level} {zipf:.2f}')
        with open(os.path.join(ROOT, 'difficulty', f'{lang}.txt'), 'w', encoding='utf8') as f:
            f.write('\n'.join(lines) + '\n')
        print(f'{lang}: {len(lines)} words rated')


if __name__ == '__main__':
    main()
