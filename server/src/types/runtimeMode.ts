// エンジンの型検査だけが読む印。カードデータの検査（check-card-types）はこのファイルを含めないので、Runtime<T> の欄が never になる
export {}
declare global { interface ActionMode { run: true } }
