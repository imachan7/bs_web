// audit:reach（#1826）の場面集め。全カードの効果を対話ありで発火させ（fireAll）、
// 選択待ちが立つたびに「形」で代表1件だけ残す。代表については、エンジンが受け付ける答えを
// 盤面の写しに handleAction して求め、選ぶ人の view（viewFor）と一緒に返す。
// 画面に映して押す側は scripts/ui-reach/run.ts。
import { handleAction } from "../../server/src/logic/GameEngine"
import { getCard, viewFor } from "../../server/src/logic/GameState"
import type { GameState, GameView, PendingChoice, PlayerId } from "../../server/src/type"

// 答え1つ。payload は resolveChoice の中身そのもの（type を除く）。
// press は画面側が押す手順の種類：
//   target＝場のカード（instanceId）／option＝選択肢ボタン／card＝カード位置（手札は手札のカード、
//   それ以外は選択肢欄のボタン）／skip＝見送り／order＝順番を振って決定／
//   allocation＝配分を決めて確定／spread＝コア取り除きの内訳ドックで1個ぶん
export interface ReachAnswer {
    press: "target" | "option" | "card" | "skip" | "order" | "allocation" | "spread"
    label: string
    payload: Record<string, unknown>
    // 候補の居場所（自分・相手 × 種類）。形の一部でもある
    where: string
}

export interface ReachScene {
    shape: string
    cardId: string
    label: string
    prompt: string
    view: GameView
    answers: ReachAnswer[]
    // エンジンが受け付ける答えの payload 全部（押すのは answers の一部だけ。逆向き検査用）
    accepted: Record<string, unknown>[]
    // エンジンが断った答え（候補に並んでいるのに受け付けないもの）。画面側の逆向き検査と突き合わせる
    refused: { label: string; payload: Record<string, unknown>; reason: string }[]
}

export interface CollectResult {
    scenes: ReachScene[]
    pendings: number
    crashes: string[]
    ms: number
}

const other = (pid: PlayerId): PlayerId => (pid === "p1" ? "p2" : "p1")

// 候補の個体がどこにいるか（選ぶ人から見て自分・相手 × 種類）
function whereOfInstance(s: GameState, chooser: PlayerId, instanceId: string): string {
    for (const pid of [chooser, other(chooser)] as PlayerId[]) {
        const side = pid === chooser ? "自分" : "相手"
        const f = s.players[pid].field
        if (f.combinedBraves.some((i) => i.instanceId === instanceId)) return `${side}の合体中ブレイヴ`
        if (f.spirits.some((i) => i.instanceId === instanceId)) {
            const inst = f.spirits.find((i) => i.instanceId === instanceId)!
            return `${side}の${getCard(inst.cardId).type === "brave" ? "ブレイヴ（スピリット状態）" : "スピリット"}`
        }
        if (f.ultimates.some((i) => i.instanceId === instanceId)) return `${side}のアルティメット`
        if (f.nexuses.some((i) => i.instanceId === instanceId)) return `${side}のネクサス`
        if (f.grandwalkers.some((i) => i.instanceId === instanceId)) return `${side}の創界神ネクサス`
        if ((f.magics ?? []).some((i) => i.instanceId === instanceId)) return `${side}の場のマジック`
    }
    // コアの置き場所（リザーブ等）の疑似候補や、場を離れた個体
    return `場にいない候補（${instanceId}）`
}

function cardNameOf(s: GameState, instanceId: string): string {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = s.players[pid].field
        const hit = [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers, ...f.combinedBraves, ...(f.magics ?? [])].find(
            (i) => i.instanceId === instanceId,
        )
        if (hit) return getCard(hit.cardId).name
    }
    return instanceId
}

const countBucket = (n: number): string => (n <= 1 ? "1" : n === 2 ? "2" : n <= 4 ? "3-4" : "5+")

// 形＝kind／cardZone／PendingChoice で値の入っている欄の組／action.type／
// 候補の居場所と種類の組／見送れるか。選択肢・候補の数は、多いときにだけ起きる
// 「最後のボタンが隠れる」形を代表に残すため、数の段も形に入れる
function shapeOf(s: GameState, pc: PendingChoice): string {
    const fields = Object.keys(pc)
        .filter((k) => (pc as unknown as Record<string, unknown>)[k] !== undefined)
        .sort()
        .join(",")
    const wheres = new Set<string>()
    if (pc.kind === "target") for (const id of pc.candidates) wheres.add(whereOfInstance(s, pc.pid, id))
    if (pc.kind === "card") wheres.add(`${pc.cardOwner === pc.pid ? "自分" : "相手"}の${pc.cardZone ?? "?"}`)
    if (pc.orderPick) wheres.add("順番選択")
    if (pc.distributeCores) wheres.add("配分")
    const n = pc.kind === "option" ? (pc.options ?? []).length : pc.kind === "card" ? (pc.cardIndices ?? []).length : pc.candidates.length
    return [
        pc.kind,
        pc.cardZone ?? "-",
        `action:${(pc.action as { type?: string } | undefined)?.type ?? "-"}`,
        `optional:${pc.optional ? "可" : "不可"}`,
        `候補:${[...wheres].sort().join("+") || "-"}`,
        `数:${countBucket(n)}`,
        `欄:${fields}`,
    ].join("｜")
}

// 候補・選択肢・カードの位置・見送り・順番・配分を1つずつ盤面の写しに答えて、
// 断られなかったものだけを正解にする
function answersOf(s: GameState, pc: PendingChoice): { answers: ReachAnswer[]; accepted: Record<string, unknown>[]; refused: ReachScene["refused"] } {
    const tries: ReachAnswer[] = []
    if (pc.orderPick) {
        tries.push({
            press: "order",
            label: `順番（${pc.orderPick.keys.length}枚）`,
            payload: { order: [...pc.orderPick.keys] },
            where: "順番選択",
        })
    } else if (pc.distributeCores) {
        tries.push({
            press: "allocation",
            label: `配分（${pc.distributeCores.remaining}個をリザーブへ）`,
            payload: { allocation: { reserve: pc.distributeCores.remaining } },
            where: "配分",
        })
        // 置き先の場のカードも押せるか（1個だけ置いて残りはリザーブ）
        const dest = pc.distributeCores.destinations.find((d) => d !== "reserve" && !d.endsWith("_all"))
        if (dest && pc.distributeCores.remaining > 0) {
            tries.push({
                press: "allocation",
                label: `配分（${cardNameOf(s, dest)}に1個）`,
                payload: { allocation: { [dest]: 1, reserve: pc.distributeCores.remaining - 1 } },
                where: whereOfInstance(s, pc.pid, dest),
            })
        }
    } else if (pc.coreSpread) {
        // 内訳ドックは予定をためて「確定する」で1個ずつ送る形。答えそのものは通常の対象選択
        for (const id of pc.candidates) {
            tries.push({
                press: "spread",
                label: cardNameOf(s, id),
                payload: { instanceId: id },
                where: whereOfInstance(s, pc.pid, id),
            })
        }
    } else if (pc.kind === "target") {
        for (const id of pc.candidates) {
            tries.push({
                press: "target",
                label: cardNameOf(s, id),
                payload: { instanceId: id },
                where: whereOfInstance(s, pc.pid, id),
            })
        }
        // 盤面の候補と並べて出す、相手の手札（裏向き）・手元の候補（BS43-X04）
        if (pc.keepZonePick) for (const opt of pc.options ?? []) tries.push({ press: "option", label: opt, payload: { option: opt }, where: "選択肢" })
    } else if (pc.kind === "option") {
        for (const opt of pc.options ?? []) {
            tries.push({ press: "option", label: opt, payload: { option: opt }, where: "選択肢" })
        }
    } else if (pc.kind === "card") {
        const owner = s.players[pc.cardOwner ?? pc.pid]
        const zoneCards =
            pc.cardZone === "hand" ? owner.hand
            : pc.cardZone === "trash" ? owner.trashCards
            : pc.cardZone === "tegamoto" ? owner.tegamoto
            : pc.cardZone === "deck" ? owner.deck
            : (s.revealedCards?.cardIds ?? [])
        for (const idx of pc.cardIndices ?? []) {
            const cardId = zoneCards[idx]
            tries.push({
                press: "card",
                label: cardId ? getCard(cardId).name : `${pc.cardZone ?? "?"}[${idx}]`,
                payload: { cardIndex: idx },
                where: `${(pc.cardOwner ?? pc.pid) === pc.pid ? "自分" : "相手"}の${pc.cardZone ?? "?"}`,
            })
        }
    }
    if (pc.optional) tries.push({ press: "skip", label: pc.skipLabel ?? "選ばない（見送り）", payload: {}, where: "見送り" })

    // 答えが多い形（置くコアの数が36通り、候補が十数体など）は全部押すと5分に収まらない。
    // 押し方の仕組みは同じなので、居場所ごとに最初と最後、選択肢が多いときは最初・2番目・
    // 最後から2番目・最後だけ押す（最後のボタンが隠れる形は最後を押すことで見る）。
    // 受け付けるかどうかの判定自体は全ての答えについて行う
    const capped: ReachAnswer[] = []
    const byPressWhere = new Map<string, ReachAnswer[]>()
    for (const t of tries) {
        const k = t.press === "option" ? "option" : `${t.press}:${t.where}`
        if (!byPressWhere.has(k)) byPressWhere.set(k, [])
        byPressWhere.get(k)!.push(t)
    }
    for (const group of byPressWhere.values()) {
        if (group[0]!.press === "option" && group.length > 4) capped.push(group[0]!, group[1]!, group[group.length - 2]!, group[group.length - 1]!)
        else if (group.length > 2) capped.push(group[0]!, group[group.length - 1]!)
        else capped.push(...group)
    }

    const cappedSet = new Set(capped)
    const answers: ReachAnswer[] = []
    const accepted: Record<string, unknown>[] = []
    const refused: ReachScene["refused"] = []
    for (const t of tries) {
        const copy = structuredClone(s)
        let err: string | null
        try {
            err = handleAction(copy, pc.pid, { type: "resolveChoice", ...t.payload } as never)
        } catch (e) {
            err = `例外: ${e instanceof Error ? e.message : String(e)}`
        }
        if (err === null) {
            accepted.push(t.payload)
            if (cappedSet.has(t)) answers.push(t)
        } else refused.push({ label: t.label, payload: t.payload, reason: err })
    }
    return { answers, accepted, refused }
}

export async function collectScenes(shard?: { index: number; total: number }): Promise<CollectResult> {
    // fireAll の盤面作りは helpers の createGame を通る。対話あり（実サーバーと同じ
    // interactiveTargets=true）にする合図は helpers が読み込み時に見るので、先に立てる
    process.env.SMOKE_INTERACTIVE = "1"
    const { fireAll } = await import("../smoke/fireAll.js")
    const t0 = Date.now()
    const byShape = new Map<string, ReachScene>()
    let pendings = 0
    let syntheticBraveDone = false
    let syntheticAllocDone = false
    const { crashes } = fireAll({
        onPending: (ctx, s) => {
            pendings++
            const pc = s.pendingChoice
            if (!pc || s.winner) return
            // 合体中ブレイヴが候補になる選択は fireAll の盤面では一度も立たない
            // （相手側に合体ブレイヴがいない）。合体ブレイヴのいる盤面を借りて、
            // removeOneOfAnyType（スピリット/ブレイヴ/ネクサスのどれか1つ）の選択を合成する
            if (!syntheticBraveDone) {
                const owner = (["p1", "p2"] as PlayerId[]).find((pid) => s.players[pid].field.combinedBraves.length > 0)
                if (owner) {
                    syntheticBraveDone = true
                    const brave = s.players[owner].field.combinedBraves[0]!
                    const host = s.players[owner].field.spirits[0]
                    const chooser = other(owner)
                    const copy = structuredClone(s)
                    copy.pendingChoice = {
                        pid: chooser,
                        kind: "target",
                        prompt: "効果：破壊するスピリット/ブレイヴ/ネクサスを選んでください（合成場面）",
                        candidates: [brave.instanceId, ...(host ? [host.instanceId] : [])],
                        optional: false,
                        selfInstanceId: null,
                        action: { type: "removeOneOfAnyType", mode: "destroy" },
                    } as PendingChoice
                    const shape = shapeOf(copy, copy.pendingChoice)
                    if (!byShape.has(shape)) {
                        const { answers, accepted, refused } = answersOf(copy, copy.pendingChoice)
                        byShape.set(shape, {
                            shape,
                            cardId: brave.cardId,
                            label: "合成：合体中ブレイヴ候補（fireAllでは出ない形）",
                            prompt: copy.pendingChoice.prompt,
                            view: structuredClone(viewFor(copy, { kind: "player", pid: chooser })),
                            answers,
                            accepted,
                            refused,
                        })
                    }
                }
            }
            // 【烈神速】の配分（distributeCores）も fireAll では立たない。盤面を借りて合成する
            if (!syntheticAllocDone && s.players[pc.pid].field.spirits.length >= 2 && s.players[pc.pid].hand.length > 0) {
                syntheticAllocDone = true
                const me = s.players[pc.pid]
                const targets = [...me.field.spirits, ...me.field.ultimates, ...me.field.nexuses]
                const copy = structuredClone(s)
                copy.pendingChoice = {
                    pid: pc.pid,
                    kind: "option",
                    prompt: "【烈神速】：トラッシュのコア3個を置く場所を決めてください（合成場面）",
                    candidates: [],
                    options: ["リザーブに置く", ...targets.map((t) => `${getCard(t.cardId).name}に置く`), "残り全部をリザーブに置く"],
                    optional: false,
                    selfInstanceId: null,
                    action: { type: "noop" },
                    distributeCores: {
                        remaining: 3,
                        destinations: ["reserve", ...targets.map((t) => t.instanceId), "reserve_all"],
                        handIndex: 0,
                        cardId: me.hand[0]!,
                    },
                } as PendingChoice
                const shape = shapeOf(copy, copy.pendingChoice)
                if (!byShape.has(shape)) {
                    const { answers, accepted, refused } = answersOf(copy, copy.pendingChoice)
                    byShape.set(shape, {
                        shape,
                        cardId: me.hand[0]!,
                        label: "合成：烈神速の配分（fireAllでは出ない形）",
                        prompt: copy.pendingChoice.prompt,
                        view: structuredClone(viewFor(copy, { kind: "player", pid: pc.pid })),
                        answers,
                        accepted,
                        refused,
                    })
                }
            }
            const shape = shapeOf(s, pc)
            if (byShape.has(shape)) return
            const { answers, accepted, refused } = answersOf(s, pc)
            byShape.set(shape, {
                shape,
                cardId: ctx.card.cardId,
                label: ctx.label,
                prompt: pc.prompt,
                view: structuredClone(viewFor(s, { kind: "player", pid: pc.pid })),
                answers,
                accepted,
                refused,
            })
        },
    }, shard)
    return { scenes: [...byShape.values()], pendings, crashes, ms: Date.now() - t0 }
}
