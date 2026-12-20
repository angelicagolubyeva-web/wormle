"""Sort out the words that make Wormle boring, for every language.

Writes two kinds of list, which build-words.js reads:

  blocklist/<lang>-names.txt         names (HENRY, PARIS): never an answer,
                                     and not a valid guess either
  blocklist/<lang>-unknown.txt       words no dictionary knows (DOESN, GONNA,
                                     NICKY, English words in the German list,
                                     Russian words in the Ukrainian list):
                                     not answers and not guesses, like Wordle
  not-answers/<lang>-<kind>.txt      never an answer, but still a valid guess:
      plurals        YEARS, HÄNDE, ЛЮДИ
      verb-forms     GOING, TAKEN, ДЕЛАЛ, ЗНАЮТ
      word-forms     any other form that isn't how the word is listed in a
                     dictionary: OLDER, GUTEN, ЭТОГО, РУКОЙ, НОВАЯ
      abbreviations  NASA, ЦРУ, and words marked as slang
      maybe-names    words that are probably names (PETER, БИЛЛИ) but might
                     be real words too
      swears         swear words and slurs
      rare           old-fashioned words (Russian and Ukrainian)

Words are checked against real dictionaries, so this needs Python and some
data. You only need it when the raw frequency lists change.

    pip install pymorphy3 pymorphy3-dicts-ru pymorphy3-dicts-uk lemminflect simplemma spylls
    DATA=<folder> python tools/find-exclusions.py

where <folder> holds:
    en.aff, en.dic, de.aff, de.dic   Hunspell dictionaries, from
                                     github.com/wooorm/dictionaries (en, de)
    nouns.csv                        German nouns from Wiktionary, from the
                                     german-nouns package (pip download it
                                     and unzip the .whl)
    swears-<lang>.txt                swear word lists for en, de, ru (also
                                     used for uk), from
                                     github.com/LDNOOBW/List-of-Dirty-Naughty-
                                     Obscene-and-Otherwise-Bad-Words
Then run `npm run build-words`.
"""
import csv
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get('DATA', '.')

# The same letters build-words.js allows.
ALPHABETS = {
    'en': re.compile(r'^[a-z]{5}$'),
    'de': re.compile(r'^[a-zäöü]{5}$'),
    'ru': re.compile(r'^[а-я]{5}$'),
    'uk': re.compile(r'^[абвгґдеєжзиіїйклмнопрстуфхцчшщьюя]{5}$'),
}


def candidates(lang):
    """Every 5-letter word in the raw list, lowercase, like build-words.js."""
    seen = {}
    with open(os.path.join(ROOT, 'raw', f'{lang}_50k.txt'), encoding='utf8') as f:
        for line in f:
            word = line.split(' ')[0].strip().lower()
            if lang == 'ru':
                word = word.replace('ё', 'е')
            if ALPHABETS[lang].match(word):
                seen[word] = True
    return list(seen)


def frequencies(lang):
    """How often each word appears in the raw list, as a share of all words."""
    counts = {}
    with open(os.path.join(ROOT, 'raw', f'{lang}_50k.txt'), encoding='utf8') as f:
        for line in f:
            parts = line.split()
            if len(parts) == 2:
                word = parts[0].lower().replace('ё', 'е') if lang == 'ru' else parts[0].lower()
                counts.setdefault(word, int(parts[1]))
    total = sum(counts.values())
    return {word: count / total for word, count in counts.items()}


# Swear words and slurs that the downloaded lists miss.
EXTRA_SWEARS = {
    'en': {'homo', 'gook', 'spic', 'twat', 'turd', 'dong', 'poof', 'honky', 'kraut',
           'wop', 'dyke', 'fag', 'prick', 'wanker', 'bollocks', 'skank', 'slut', 'tits', 'squaw', 'retard', 'tranny'},
    'de': {'scheiß', 'wichser', 'fick', 'schwuchtel', 'hure', 'titten'},
    'ru': {'педик', 'ебало', 'пидор', 'сука', 'хуйня', 'нахуй', 'блять', 'мудак', 'сучка'},
    'uk': {'курва', 'сучка', 'срака', 'гівно', 'падло', 'пизда', 'хуйня', 'лайно', 'педик',
           'підор', 'мудак', 'сука'},
}


def is_swear(word, swears):
    """A swear word, or one with -S or -ES added (FUCKS, CUNTS, TWATS)."""
    return word in swears or any(word.endswith(end) and word[:-len(end)] in swears
                                 for end in ('s', 'es'))


def swear_list(lang):
    words = set(EXTRA_SWEARS.get(lang, ()))
    path = os.path.join(DATA, f"swears-{'ru' if lang == 'uk' else lang}.txt")
    if os.path.exists(path):
        with open(path, encoding='utf8') as f:
            words |= {line.strip().lower().replace('ё', 'е') for line in f if line.strip()}
    return words


def hunspell(lang):
    from spylls.hunspell import Dictionary
    return Dictionary.from_files(os.path.join(DATA, lang))


def english(words):
    from lemminflect import getAllLemmas, getAllInflections
    spell = hunspell('en')
    swears = swear_list('en')
    out = {k: [] for k in ('names', 'unknown', 'plurals', 'verb-forms', 'word-forms',
                           'abbreviations', 'swears')}

    for word in words:
        if is_swear(word, swears):
            out['swears'].append(word)
            continue
        # The list is all lowercase. A word the dictionary only knows with a
        # capital (HENRY, PARIS) is a name; only in capitals (NASA) is an
        # abbreviation; not at all (GONNA, DOESN) is slang or a fragment.
        if not spell.lookup(word):
            if spell.lookup(word.capitalize()):
                out['names'].append(word)
            elif spell.lookup(word.upper()):
                out['abbreviations'].append(word)
            else:
                out['unknown'].append(word)
            continue

        lemmas = getAllLemmas(word)

        def inflection_of(upos, tags):
            return any(word in getAllInflections(lemma, upos=upos).get(tag, ())
                       for lemma in lemmas.get(upos, ()) if lemma != word for tag in tags)

        # A word ending in -S that is another word plus S goes, even if it is
        # listed as a word of its own (MEANS, NEEDS, GOODS) or lemminflect
        # doesn't know it (KOOKS). NEWS, GLASS, BONUS, BASIS stay.
        if (word.endswith('s') and not word.endswith(('ss', 'us', 'is')) and word != 'news'
                and (inflection_of('NOUN', ('NNS',)) or inflection_of('VERB', ('VBZ',))
                     or (not lemmas and spell.lookup(word[:-1])))):
            out['plurals'].append(word)
            continue

        # Anything ending in -ING or -ED that comes from a verb goes, even if
        # it is a noun too (GOING, BEING); THING, STING and NAKED stay.
        if (word.endswith(('ing', 'ed')) and word not in lemmas.get('VERB', ())
                and inflection_of('VERB', ('VBG', 'VBD', 'VBN'))):
            out['verb-forms'].append(word)
        elif any(word in forms for forms in lemmas.values()):
            continue  # a dictionary form in its own right (NEWS, FOUND)
        # A plural noun (YEARS, WOMEN) ...
        elif inflection_of('NOUN', ('NNS',)):
            out['plurals'].append(word)
        # ... or another verb form (TAKEN, WROTE, LOOKS).
        elif inflection_of('VERB', ('VBD', 'VBN', 'VBG', 'VBZ')):
            out['verb-forms'].append(word)
        # ... or some other form, like OLDER or WORST.
        elif lemmas:
            out['word-forms'].append(word)
    return out


def german(words):
    spell = hunspell('de')
    swears = swear_list('de')

    # Wiktionary nouns: every singular and plural form, split into ordinary
    # nouns and names (first names, surnames, places).
    csv.field_size_limit(sys.maxsize)
    singular, plural, name_forms, headwords = set(), set(), set(), set()
    name_kinds = {'Vorname', 'Nachname', 'Toponym', 'Eigenname', 'Straßenname'}
    with open(os.path.join(DATA, 'nouns.csv'), encoding='utf8') as f:
        for row in csv.DictReader(f):
            is_name = bool(name_kinds & set(row['pos'].split(',')))
            for column, value in row.items():
                if not value or column is None:
                    continue
                value = value.lower()
                if column.startswith('nominativ singular'):
                    headwords.add(value)  # how a noun is listed: HAUS, not HAUSE
                if is_name and ('singular' in column or 'plural' in column):
                    name_forms.add(value)
                elif 'plural' in column:
                    plural.add(value)
                elif 'singular' in column:
                    singular.add(value)
    nouns = singular | plural
    any_singular = singular | name_forms  # SONNE is listed as a name too

    out = {k: [] for k in ('names', 'maybe-names', 'unknown', 'plurals', 'verb-forms',
                           'word-forms', 'abbreviations', 'swears')}
    import simplemma
    for word in words:
        if is_swear(word, swears):
            out['swears'].append(word)
            continue
        # The list is all lowercase, so a word also spelled lowercase (a verb
        # like RUFEN or WAREN, an adjective like ROTEN) is never a name or plural.
        if spell.lookup(word):
            # A verb form (WERDE, KOMMT, SAGTE) has an infinitive for its base
            # form. Words that are nouns too (LIEBE, SONNE, MACHT) stay.
            lemma = simplemma.lemmatize(word, lang='de')
            if (lemma != word and lemma.endswith('n') and spell.lookup(lemma)
                    and word not in any_singular):
                out['verb-forms'].append(word)
            # Any other form (GUTEN, DIESE, ÄLTER) unless it is a noun as listed.
            elif lemma != word and word not in headwords:
                out['word-forms'].append(word)
            continue
        if word in name_forms and word not in nouns:
            out['names'].append(word)
        elif word in plural and word not in singular:
            out['plurals'].append(word)
        elif word in headwords:
            pass  # an ordinary noun (HAUS, ZEIT)
        elif word in nouns:
            out['word-forms'].append(word)  # a case form like HAUSE or TAGES
        elif spell.lookup(word.capitalize()):
            # Only known with a capital, but not in the noun list: mostly
            # names (PETER, DAVID), but a few real nouns (GEBER) too, so these
            # stay guessable and are only kept out of the answers.
            out['maybe-names'].append(word)
        elif spell.lookup(word.upper()):
            out['abbreviations'].append(word)
        else:
            # Unknown: slang (GEHTS), a name, or an English word (SORRY).
            out['unknown'].append(word)
    return out


def slavic(words, lang):
    import pymorphy3
    from pymorphy3.units import DictionaryAnalyzer
    morph = pymorphy3.MorphAnalyzer(lang=lang)
    swears = swear_list(lang)

    def known(parse):
        return any(type(unit) is DictionaryAnalyzer for unit, *_ in parse.methods_stack)

    def every(parses, test):
        return all(test(p.tag) for p in parses)

    name_tags = {'Name', 'Surn', 'Patr', 'Geox', 'Orgn', 'Trad'}
    verb_forms = {'VERB', 'GRND', 'PRTF', 'PRTS'}  # not infinitives: ДЕЛАТЬ stays

    # The Ukrainian subtitles are full of Russian. A word that is relatively
    # at least 1.5 times as common in the Russian list (ОЧЕНЬ, ВЕЧЕР; shared
    # words like РУКА, ВОДА are about even) is treated as Russian, unless the
    # Ukrainian dictionary has it as a word of its own (АГЕНТ, БОМБА).
    if lang == 'uk':
        uk_freq, ru_freq = frequencies('uk'), frequencies('ru')

    def russian(word, parses):
        if lang != 'uk' or ru_freq.get(word, 0) < 1.5 * uk_freq[word]:
            return False
        return not any(p.normal_form == word and not (name_tags | {'Dist', 'Erro'}) & p.tag.grammemes
                       for p in parses)

    out = {k: [] for k in ('names', 'maybe-names', 'unknown', 'plurals', 'verb-forms',
                           'word-forms', 'abbreviations', 'swears', 'rare')}
    for word in words:
        parses = [p for p in morph.parse(word) if known(p)]
        if (word in swears or any(p.normal_form in swears for p in parses)
                or any('Obsc' in p.tag.grammemes for p in parses)):
            out['swears'].append(word)
        elif not parses or russian(word, parses):
            # Not in the dictionary: a foreign name (ХЕЙЛИ), slang, or a word
            # from the other language (ЗАЧЕМ in the Ukrainian list).
            out['unknown'].append(word)
        elif every(parses, lambda t: name_tags & t.grammemes):
            out['names'].append(word)
        # Most likely a name (ГЕНРИ, БИЛЛИ, ПОЛОМ as a surname), and its other
        # readings aren't dictionary forms either. Kept guessable, since
        # those readings are still real words. МАРКА and ВІТЕР stay.
        elif name_tags & parses[0].tag.grammemes and not any(
                p.normal_form.replace('ё', 'е') == word and not name_tags & p.tag.grammemes
                for p in parses):
            out['maybe-names'].append(word)
        elif (every(parses, lambda t: {'Abbr', 'Slng', 'Infr'} & t.grammemes)
              or {'Slng', 'Obsc'} & parses[0].tag.grammemes):
            out['abbreviations'].append(word)
        elif every(parses, lambda t: {'Dist', 'Erro'} & t.grammemes):
            # Misspelled or distorted. In Ukrainian this is mostly Russian
            # words (ЛУЧШЕ, ВДРУГ), so treat them as unknown.
            out['unknown'].append(word)
        elif every(parses, lambda t: 'Arch' in t.grammemes):
            out['rare'].append(word)
        # Plural if every reading is plural: nouns (ЛЮДИ), adjectives (НОВЫЕ),
        # verbs (ЗНАЮТ). Numbers (ШІСТЬ) are never plurals.
        elif every(parses, lambda t: 'plur' in t.grammemes and t.POS != 'NUMR'):
            out['plurals'].append(word)
        elif every(parses, lambda t: t.POS in verb_forms and 'infn' not in t.grammemes):
            out['verb-forms'].append(word)
        # Any other form that isn't how the word is listed in a dictionary:
        # cases (РУКОЙ, ЭТОГО) and feminine or neuter adjectives (НОВАЯ).
        elif not any(p.normal_form.replace('ё', 'е') == word for p in parses):
            out['word-forms'].append(word)
    return out


FINDERS = {
    'en': english,
    'de': german,
    'ru': lambda words: slavic(words, 'ru'),
    'uk': lambda words: slavic(words, 'uk'),
}


def write(folder, name, words):
    os.makedirs(os.path.join(ROOT, folder), exist_ok=True)
    with open(os.path.join(ROOT, folder, name), 'w', encoding='utf8') as f:
        f.write(''.join(w.upper() + '\n' for w in words))


for lang, find in FINDERS.items():
    found = find(candidates(lang))
    for kind, words in found.items():
        if kind in ('names', 'unknown'):
            write('blocklist', f'{lang}-{kind}.txt', words)
        else:
            write('not-answers', f'{lang}-{kind}.txt', words)
    print(lang + ': ' + ', '.join(f'{len(w)} {k}' for k, w in found.items()))
