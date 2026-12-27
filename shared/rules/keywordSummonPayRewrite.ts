// キーワード召喚の「コストを支払わずに」を有償の支払いに書き換える継続効果
// （globalConstraint "keywordSummonPayRewrite"。BSC33-052-1、F47-43）。
// 判定はここ1か所：画面（候補表示・起動可否）とサーバー（選択を聞くか・候補の絞り）が同じ関数を読む。
// 書き換えは発生源の持ち主のキーワードだけに効く（相手の【オンステージ】/【フレンド】では聞かれない）。
// 複数の発生源があっても書き換えは1回だけ（言葉の書き換えなので重ならない。#2125 設計の読み）。
import type { CardInstance, EffectPay, Keyword, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { entryActive } from "./effectStop"
import { currentLevel, effectSources } from "./level"

export interface KeywordSummonPayRewrite {
    pay: Exclude<EffectPay, "free">
    source: CardInstance
}

// 持ち主の場に有効な書き換えがあれば、その支払いを返す（無ければ null）。
// Lv・condition は entryActive、時間帯はエントリの phase／turn をここで見る（onstageSubstituteOptions と同じ）
export function keywordSummonPayRewrite(board: Board, pid: PlayerId, keyword: Keyword): KeywordSummonPayRewrite | null {
    for (const inst of effectSources(board, pid)) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "keywordSummonPayRewrite") continue
            if (!effect.constraint.keywords.includes(keyword)) continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (pid === board.turnPlayer)) continue
            noteCoverage(effect, "globalConstraint")
            return { pay: effect.constraint.pay, source: inst }
        }
    }
    return null
}

// summonedBy の文字列が書き換え対象のキーワードか。対象は無償召喚の経路を持つ
// 【オンステージ】（summon from:"hand"）・【フレンド】（moveCards from:"revealed"）・
// 【進化】/【超進化】（moveCards from:"hand"）だけ。
// それ以外の summonedBy（他の効果の無償召喚）では書き換えを聞かない
export function keywordSummonPayRewriteKeyword(summonedBy: string | undefined): Keyword | null {
    if (summonedBy === "onstage" || summonedBy === "friend" || summonedBy === "shinka" || summonedBy === "choshinka") return summonedBy
    return null
}
