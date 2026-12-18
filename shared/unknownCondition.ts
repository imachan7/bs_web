// 条件判定の網羅検査（const _exhaustive: never）に落ちた未知の形の扱い（#1523）。
// カードデータは型検査（check-card-types）に入っているため、ここへ来るのは型に軸を
// 足して判定を書き忘れたときか、型を通らない経路で条件が作られたときだけ。
// docs/WORKER_RULES.md の決まりどおり、テスト・開発では例外、本番ではログを出して
// その効果だけ不発にする（判定関数の戻り値で不発を表す）。
// クライアントの束ねでは scripts/build-client.mjs が process.env.NODE_ENV を置き換える

function unknownConditionMessage(name: string, cond: never): string {
    const msg = `想定外の ${name} condition: ${JSON.stringify(cond)}`
    if (process.env.NODE_ENV === "production") {
        console.error(msg)
        return msg
    }
    throw new Error(msg)
}

// 真偽で判定する条件関数用。本番では false（不発）を返す
export function unknownCondition(name: string, cond: never): false {
    unknownConditionMessage(name, cond)
    return false
}

// 理由の文字列で判定する条件関数用。本番では理由の文字列（不発）を返す
export function unknownConditionReason(name: string, cond: never): string {
    return unknownConditionMessage(name, cond)
}
