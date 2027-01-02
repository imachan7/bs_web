// 同時発揮の列で後回しにした誘発の Lv の見直し（公式 Q2717。2026-11-13 ユーザー決定）。
// 自分の番が来た時点の Lv でも levels を満たさなければ発揮しない。
// 見るのは Lv だけ：効果を失った・場を離れた発生源の扱いは各経路の既存の判定のまま（場にいない発生源は見直さない）

import type { GameState } from "../type"
import { currentLevel, findInstanceAnywhere, getCard, log } from "./GameState"
import { ownerPidOfInstance } from "./oncePerTurn"
import { effectActiveAtLevel, timedContentsOn } from "../../../shared/rules"
import { effectLevelMet } from "../../../shared/rules/ignoreEffectLevel"
import { isWaiting } from "../../../shared/rules/waiting"

export interface LevelRecheck {
    instanceId: string
    effectId: string
    // 集めた時点で Lv だけが足りなかった項目（解決する時点で Lv を見る。Q7756・Q17059）。
    // 取り出す時点でまだ足りなければ、ログを出さずに落とす（derivedSettle.takeLane）
    lateLevel?: true
}

// Lv が足りなければ、その時点の Lv とカード名を返す（ログは出さない）
function levelShortfall(state: GameState, ref: LevelRecheck): { name: string; level: number } | undefined {
    const src = findInstanceAnywhere(state, ref.instanceId)
    if (!src || ownerPidOfInstance(state, src) === undefined) return undefined
    const granted = timedContentsOn(state, src).flatMap((c) => (c.type === "grantEntry" ? ("entry" in c ? [c.entry] : getCard(c.cardId).effects.filter((e) => e.id === c.effectId)) : []))
    const effect = getCard(src.cardId).effects.find((e) => e.id === ref.effectId) ?? granted.find((e) => e.id === ref.effectId)
    if (!effect || !("levels" in effect)) return undefined
    // 消滅待機の個体は取り除き直前のLvで判定（PENDING_STATE §1。集める時点の fieldEventTriggers と同じ）
    const w = src.waiting
    const level = w?.kind === "vanish" && w.levelAtVanish !== undefined ? w.levelAtVanish : currentLevel(src).level
    if (effectLevelMet(src, effect.levels ?? null, level)) return undefined
    return { name: getCard(src.cardId).name, level }
}

// ログを出さずに Lv だけを見る（預けた項目を取り出すときの落とし判定用）
export function levelMet(state: GameState, ref: LevelRecheck): boolean {
    return levelShortfall(state, ref) === undefined
}

// 満たさなければログを残して false
export function levelStillMet(state: GameState, ref: LevelRecheck): boolean {
    const short = levelShortfall(state, ref)
    if (short === undefined) return true
    log(state, `${short.name}はLv${short.level}になっていたため、その効果は発揮しなかった。`)
    return false
}

// 起導の後続（「そのバースト発動後、〜」）の発生源判定（BS32。Q952・Q954）。
// levelStillMet と違い、場にいない発生源・消滅／破壊の待機中の発生源は通さない
// （ソウルコアを置いて消滅したら、バースト発動自体はできるが後続は発揮できない）
export function sourceAtLevels(state: GameState, ref: { instanceId: string; levels: number[] }): boolean {
    const src = findInstanceAnywhere(state, ref.instanceId)
    if (!src || ownerPidOfInstance(state, src) === undefined || isWaiting(src)) {
        if (src) log(state, `${getCard(src.cardId).name}は場にいないため、その効果は発揮しなかった。`)
        return false
    }
    const level = currentLevel(src).level
    if (ref.levels.includes(level)) return true
    log(state, `${getCard(src.cardId).name}はLv${level}になっていたため、その効果は発揮しなかった。`)
    return false
}
