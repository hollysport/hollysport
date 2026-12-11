/*
 * Ortak sahte Supabase/PostgREST veri katmanı.
 * Yalnızca test sürecinde çağrılır; GERÇEK VERİTABANINA
 * hiçbir istek atılmaz. Tüm çağrılar `dbState` altına kaydedilir
 * ki testler yazılan satırları/rotaları doğrulayabilsin.
 */
export const dbState = {
    /* POST insertleri: { table, row } */
    inserts: [],
    /* tablo → döndürülecek hata (insert hatası simülasyonu) */
    insertErrors: new Map(),
    /* tablo → tekil select satırı (maybeSingle/single) */
    selectRows: new Map(),
    /* Storage: { bucket, path, contentType, length } */
    uploads: [],
    removes: [],
    signedUrls: [],
    uploadError: null,
    removeError: null,
    /* RPC: { name, args } */
    rpcCalls: [],
    rpcResults: new Map(),
};

export function resetDbState() {
    dbState.inserts.length = 0;
    dbState.insertErrors.clear();
    dbState.selectRows.clear();
    dbState.uploads.length = 0;
    dbState.removes.length = 0;
    dbState.signedUrls.length = 0;
    dbState.uploadError = null;
    dbState.removeError = null;
    dbState.rpcCalls.length = 0;
    dbState.rpcResults.clear();
}

function singleResult(table) {
    if (dbState.selectRows.has(table)) {
        return { data: dbState.selectRows.get(table), error: null };
    }

    return {
        data: null,
        error: { message: "İsteklenen kayıt bulunamadı.", code: "PGRST116" },
    };
}

async function execute(table, state) {
    if (state.insert) {
        const insertError = dbState.insertErrors.get(table) ?? null;

        if (insertError) {
            return { data: null, error: insertError };
        }

        dbState.inserts.push({ table, row: state.insert });
        return { data: null, error: null };
    }

    if (state.update || state.delete) {
        return { data: null, error: null };
    }

    if (state.select) {
        return { data: [], error: null };
    }

    return { data: null, error: null };
}

function createQuery(table) {
    const state = {
        table,
        select: null,
        insert: null,
        update: null,
        delete: false,
        filters: [],
    };

    const query = {
        select(columns) {
            state.select = columns ?? "*";
            return query;
        },
        insert(row) {
            state.insert = row;
            return query;
        },
        upsert(row) {
            state.insert = row;
            return query;
        },
        update(row) {
            state.update = row;
            return query;
        },
        delete() {
            state.delete = true;
            return query;
        },
        eq(column, value) {
            state.filters.push([column, value]);
            return query;
        },
        neq(column, value) {
            state.filters.push([column, value]);
            return query;
        },
        in(column, value) {
            state.filters.push([column, value]);
            return query;
        },
        is(column, value) {
            state.filters.push([column, value]);
            return query;
        },
        order() {
            return query;
        },
        limit() {
            return query;
        },
        maybeSingle() {
            return Promise.resolve(singleResult(table));
        },
        single() {
            return Promise.resolve(singleResult(table));
        },
        then(onFulfilled, onRejected) {
            return Promise.resolve(execute(table, state)).then(
                onFulfilled,
                onRejected,
            );
        },
    };

    return query;
}

function createStorage(bucketHolder) {
    return {
        async upload(objectPath, body, options) {
            if (dbState.uploadError) {
                return { data: null, error: dbState.uploadError };
            }

            const length =
                body instanceof Uint8Array
                    ? body.length
                    : Number(body?.length ?? 0);

            dbState.uploads.push({
                bucket: bucketHolder.bucket,
                path: objectPath,
                contentType: options?.contentType ?? null,
                length,
            });

            return { data: { path: objectPath }, error: null };
        },
        async remove(paths) {
            if (dbState.removeError) {
                return { data: null, error: dbState.removeError };
            }

            dbState.removes.push({ bucket: bucketHolder.bucket, paths });
            return { data: paths, error: null };
        },
        async createSignedUrl(objectPath, expiresIn) {
            dbState.signedUrls.push({
                bucket: bucketHolder.bucket,
                path: objectPath,
                expiresIn,
            });

            return {
                data: { signedUrl: "https://storage.test/signed", path: objectPath },
                error: null,
            };
        },
    };
}

export function createFakeSupabase() {
    return {
        from(table) {
            return createQuery(table);
        },
        rpc(name, args) {
            dbState.rpcCalls.push({ name, args });
            const result = dbState.rpcResults.get(name) ?? {
                data: true,
                error: null,
            };
            return Promise.resolve(result);
        },
        storage: {
            from(bucket) {
                return createStorage({ bucket });
            },
        },
    };
}
