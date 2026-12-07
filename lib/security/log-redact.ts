/*
 * Log maskesi — console'a basılan veritabanı hata metinlerindeki
 * kişisel verileri gizler.
 *
 * Postgres/PostgREST `detail` alanı iki tehlikeli format taşır:
 *   1) "Failing row contains (ad, e-posta, tel, ...)"
 *      → insert/update satırının TÜM kolon değerleri
 *   2) "Key (email)=(ornek@ornek.com) already exists."
 *      → ihlal eden kolonun değeri (e-posta, telefon vb.)
 *
 * Hata ayıklama için mesaj, kod, constraint/kolon adları ve
 * kimlik (UUID) değerleri KORUNUR; yalnızca kişisel değerler
 * maskelenir.
 */

/* Kişisel veri taşıyan kolon adları (Key (...)=(...) içinden) */
const PII_KEY_PATTERN =
    /\(\s*(email|phone|full_name|contact_info|name|birth_date|gender|notes|age|height|weight)\s*\)=\s*\([^)]*\)/gi;

/* E-posta benzeri değerler (serbest metin içinde) */
const EMAIL_PATTERN =
    /[^\s"'()[\],;<>]+@[^\s"'()[\],;<>]+\.[A-Za-z]{2,}/g;

/* "Failing row contains (...)" ve devamı */
const FAILING_ROW_PATTERN = /Failing row contains[\s\S]*/gi;

const REDACTED_KEY = "($1)=[gizlendi]";
const REDACTED_EMAIL = "[e-posta gizlendi]";
const REDACTED_ROW = "Failing row contains [satır içeriği gizlendi]";

/**
 * Hata metnini maskeler. Girdi boş/null ise `undefined` döner
 * (loglarda alan atlanır).
 */
export function redactDbErrorText(
    value: string | null | undefined,
): string | undefined {
    if (!value) {
        return undefined;
    }

    return value
        .replace(FAILING_ROW_PATTERN, REDACTED_ROW)
        .replace(PII_KEY_PATTERN, REDACTED_KEY)
        .replace(EMAIL_PATTERN, REDACTED_EMAIL);
}
