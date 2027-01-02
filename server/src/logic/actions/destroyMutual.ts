// お互いが1体ずつ選んで破壊する／残す効果（destroy.ts から移設）
import { effectiveBp, spiritHasKeyword } from "../../../../shared/rules"
import type { CardInstance, PlayerId } from "../../type"
import { destroyTargetsBatch, findSpiritAny, requestChoice, resistanceAgainst } from "../EffectModules"
import { log } from "../GameState"
import { targetableSpirits } from "../targeting"
import { attemptOf } from "./filter"
import type { ActionHandler, ActionRegistry } from "./types"

// 「お互い、フィールドのスピリット1体を選び、破壊する」（BS05吸血女王カーミラLv3）。
// destroyAllExceptChosenColorsHandlerと同じ二段階choiceパターン：発生源の持ち主（own）→相手（opponent）の
// 順に、フィールド（両陣営どちらでも可）から1体を指定させる。進捗はaction.chosenOwn/chosenOpp/awaitingで持ち回る。
// 二段階目の選択はrequestChoiceのpidに相手を渡すが、実行者（resolveActionのowner引数）は
// 発生源の持ち主のまま解決する（destroyAllExceptChosenColorsと同じ「相手に選ばせて自分の効果として解決する」形）
const mutualDestroyChoiceHandler: ActionHandler<"mutualDestroyChoice"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId, destroyContext } = ctx
    // keywordExclude（BS09-016闇騎士モルドレッド＝【転召】を持たない）：候補から除外する。
    // 一時付与・継続付与も見るので spiritHasKeyword で判定する
    // 選ぶのが誰でも効果は発生源の持ち主のものなので、耐性は持ち主を attempt の actor として見る（2026-11-03 ユーザー確認）
    const destroyAttempt = { ...attemptOf(ctx, "destroy", "targeted"), probing: true as const }
    const eligible = (pid: PlayerId, s: CardInstance): boolean =>
        (action.keywordExclude === undefined || !spiritHasKeyword(state, pid, s, action.keywordExclude)) &&
        resistanceAgainst(state, pid, s, destroyAttempt) === null
    const allSpiritIds = (): string[] => [
        ...targetableSpirits(state, "p1", (s) => eligible("p1", s)).map((s) => s.instanceId),
        ...targetableSpirits(state, "p2", (s) => eligible("p2", s)).map((s) => s.instanceId),
    ]
    // eachOwn：「お互い、それぞれのスピリット1体を破壊」（BS01-125）。各自は自分のフィールドからだけ選ぶ。
    // 選べるスピリットが無い側は "" にして飛ばす
    const ownIds = (pid: PlayerId): string[] => targetableSpirits(state, pid, (s) => eligible(pid, s)).map((s) => s.instanceId)
    const candidatesFor = (pid: PlayerId): string[] => (action.eachOwn ? ownIds(pid) : allSpiritIds())

    let chosenOwn = action.chosenOwn
    let chosenOpp = action.chosenOpp

    if (state.interactiveTargets) {
        if (action.awaiting === "own" && targetInstanceId !== undefined) chosenOwn = targetInstanceId
        if (action.awaiting === "opponent" && targetInstanceId !== undefined) chosenOpp = targetInstanceId

        if (chosenOwn === undefined && action.eachOwn && ownIds(owner).length === 0) chosenOwn = ""
        if (chosenOpp === undefined && action.eachOwn && ownIds(opp).length === 0) chosenOpp = ""
        if (chosenOwn === undefined) {
            requestChoice(
                state,
                owner,
                `${sourceName}：破壊するスピリットを選んでください`,
                candidatesFor(owner),
                false,
                { ...action, awaiting: "own", ...(chosenOpp !== undefined ? { chosenOpp } : {}) },
                self,
            )
            return
        }
        if (chosenOpp === undefined) {
            // 選ぶのは相手、実行者は発生源の持ち主。候補が1体で選択待ちを立てないときも実行者を保つため chooserPid で渡す（#559）
            requestChoice(
                state,
                owner,
                `${sourceName}：破壊するスピリットを選んでください`,
                candidatesFor(opp),
                false,
                { ...action, awaiting: "opponent", chosenOwn },
                self,
                "target",
                undefined,
                opp,
            )
            return
        }
    } else {
        // 非対話時：各プレイヤーが「相手フィールドの実効BP最大」を自動選択する
        // （プレイヤー選択の決定的簡略化。pickEnemyByBpと同じ考え方。相手フィールドが空なら自分フィールドから選ぶ）
        const pickMaxBp = (fromPid: PlayerId, viewerPid: PlayerId): string | undefined => {
            const spirits = targetableSpirits(state, fromPid, (s) => eligible(fromPid, s))
            if (spirits.length === 0) return undefined
            return spirits.reduce((best, s) =>
                effectiveBp(state, fromPid, s) > effectiveBp(state, fromPid, best) ? s : best,
            ).instanceId
        }
        // eachOwn は自分のスピリットを差し出すので、各自の実効BP最小を選ぶ（決定的簡略化）
        const pickMinBp = (pid: PlayerId): string | undefined => {
            const spirits = targetableSpirits(state, pid, (s) => eligible(pid, s))
            if (spirits.length === 0) return undefined
            return spirits.reduce((best, s) => (effectiveBp(state, pid, s) < effectiveBp(state, pid, best) ? s : best)).instanceId
        }
        if (action.eachOwn) {
            chosenOwn ??= pickMinBp(owner)
            chosenOpp ??= pickMinBp(opp)
        }
        if (chosenOwn === undefined) chosenOwn = pickMaxBp(opp, owner) ?? pickMaxBp(owner, owner)
        if (chosenOpp === undefined) chosenOpp = pickMaxBp(owner, opp) ?? pickMaxBp(opp, opp)
    }

    const destroyedIds = new Set<string>()
    const batch: { pid: PlayerId; instanceId: string }[] = []
    for (const id of [chosenOwn, chosenOpp]) {
        if (id === undefined || destroyedIds.has(id)) continue
        const found = findSpiritAny(state, id)
        if (!found) continue
        if (!eligible(found.pid, found.inst)) continue
        destroyedIds.add(id)
        batch.push({ pid: found.pid, instanceId: found.inst.instanceId })
    }
    if (batch.length > 0) destroyTargetsBatch(state, owner, batch, destroyContext)
    if (destroyedIds.size === 0) log(state, `${sourceName}：対象がいなかった。`)
    return
}

// mutualDestroyChoiceの否定版（BS12-015冥王神龍クロノ・ハデス【合体時】『破壊時』）：
// 「お互い、それぞれのスピリット1体を指定する。指定されなかったスピリットすべてを破壊する」。
// 二段階choiceパターンは同じだが、各自は**自分の**フィールドから1体だけを指定できる
// （mutualDestroyChoiceは相手フィールドも選べる点が違う）。破壊待機中の発生源自身（self）は
// 指定候補に含めない（2026-09-06ユーザー確認：クロノ・ハデス自身は既に破壊待機中でこの効果を解決している）。
// 指定された2体を除く両陣営のスピリットすべてを破壊する
const mutualKeepChoiceHandler: ActionHandler<"mutualKeepChoice"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId, destroyContext } = ctx
    const candidatesOf = (pid: PlayerId): string[] =>
        state.players[pid].field.spirits
            .filter((s) => !self || s.instanceId !== self.instanceId)
            .map((s) => s.instanceId)

    let chosenOwn = action.chosenOwn
    let chosenOpp = action.chosenOpp

    if (state.interactiveTargets) {
        if (action.awaiting === "own" && targetInstanceId !== undefined) chosenOwn = targetInstanceId
        if (action.awaiting === "opponent" && targetInstanceId !== undefined) chosenOpp = targetInstanceId

        if (chosenOwn === undefined) {
            requestChoice(
                state,
                owner,
                `${sourceName}：残す自分のスピリットを指定してください`,
                candidatesOf(owner),
                false,
                { ...action, awaiting: "own", ...(chosenOpp !== undefined ? { chosenOpp } : {}) },
                self,
            )
            return
        }
        if (chosenOpp === undefined) {
            // 選ぶのは相手、実行者は発生源の持ち主。候補が1体で選択待ちを立てないときも実行者を保つため chooserPid で渡す（#559）
            requestChoice(
                state,
                owner,
                `${sourceName}：残す自分のスピリットを指定してください`,
                candidatesOf(opp),
                false,
                { ...action, awaiting: "opponent", chosenOwn },
                self,
                "target",
                undefined,
                opp,
            )
            return
        }
    } else {
        // 非対話時：各自が自分のフィールドの実効BP最大を自動選択（決定的簡略化）
        const pickMaxBp = (pid: PlayerId): string | undefined => {
            const spirits = targetableSpirits(state, pid, (s) => !self || s.instanceId !== self.instanceId)
            if (spirits.length === 0) return undefined
            return spirits.reduce((best, s) =>
                effectiveBp(state, pid, s) > effectiveBp(state, pid, best) ? s : best,
            ).instanceId
        }
        if (chosenOwn === undefined) chosenOwn = pickMaxBp(owner)
        if (chosenOpp === undefined) chosenOpp = pickMaxBp(opp)
    }

    const keep = new Set([chosenOwn, chosenOpp].filter((id): id is string => id !== undefined))
    const batch: { pid: PlayerId; instanceId: string }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const sp of state.players[pid].field.spirits) {
            if (self && sp.instanceId === self.instanceId) continue // 破壊待機中の発生源自身は対象外
            if (keep.has(sp.instanceId)) continue
            batch.push({ pid, instanceId: sp.instanceId })
        }
    }
    if (batch.length > 0) destroyTargetsBatch(state, owner, batch, destroyContext)
    else log(state, `${sourceName}：破壊されるスピリットがいなかった。`)
    return
}

// C15A-12（CB15-019(B) 仮面ライダーナイトサバイブ 転醒時）：
// 「相手のスピリット1体を相手が指定する。そのスピリットとこのスピリット以外のスピリットすべてを破壊する。」
// 相手のスピリットが1体もいなくても可能な限り発揮する（Q14411）。
const destroyAllExceptOpponentChosenAndSelfHandler: ActionHandler<"destroyAllExceptOpponentChosenAndSelf"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId, destroyContext } = ctx
    const oppCandidates = targetableSpirits(state, opp, () => true).map((s) => s.instanceId)

    let chosenOpp = action.chosenOpp
    if (oppCandidates.length > 0) {
        if (state.interactiveTargets) {
            if (action.awaiting === "opponent" && targetInstanceId !== undefined) chosenOpp = targetInstanceId
            if (chosenOpp === undefined) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：残す自分のスピリットを指定してください`,
                    oppCandidates,
                    false,
                    { ...action, awaiting: "opponent" },
                    self,
                    "target",
                    undefined,
                    opp,
                )
                return
            }
        } else if (chosenOpp === undefined) {
            const spirits = targetableSpirits(state, opp, () => true)
            if (spirits.length > 0) {
                chosenOpp = spirits.reduce((best, s) => (effectiveBp(state, opp, s) > effectiveBp(state, opp, best) ? s : best)).instanceId
            }
        }
    }

    const batch: { pid: PlayerId; instanceId: string }[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        for (const sp of state.players[pid].field.spirits) {
            if (self && sp.instanceId === self.instanceId) continue
            if (chosenOpp !== undefined && sp.instanceId === chosenOpp) continue
            batch.push({ pid, instanceId: sp.instanceId })
        }
    }
    if (batch.length > 0) destroyTargetsBatch(state, owner, batch, destroyContext)
    else log(state, `${sourceName}：破壊されるスピリットがいなかった。`)
    return
}

const handlers = {
    mutualDestroyChoice: mutualDestroyChoiceHandler,
    mutualKeepChoice: mutualKeepChoiceHandler,
    destroyAllExceptOpponentChosenAndSelf: destroyAllExceptOpponentChosenAndSelfHandler,
} satisfies Partial<ActionRegistry>

export default handlers
