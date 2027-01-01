// 全カードの火入れで viewFor に非公開カードの番号が漏れないかを検査する共通部（part1813）
import { assert } from "./helpers"
import { fireAll } from "./fireAll"
import { CARD_DB, getCard, viewFor } from "../../server/src/logic/GameState"
import type { GameState, PlayerId } from "../../server/src/type"

export interface AllowedLeakRule {
    role: "選ぶ人" | "待つ人" | "待ちなし" | "*"
    path: string
    actionType?: string
    usedMagicOnly?: true
    reason: string
}

// 隠れたカードと同じ番号が viewFor に届いてよい欄の道すじと理由の一覧。
// ここに無い道すじに非公開カードの番号が1件でも現れたら検査を落とす
export const ALLOWED_LEAK_PATHS: readonly AllowedLeakRule[] = [
    { role: "*", path: "events[].cardId", reason: "使用したマジック・発動したバースト・解決した効果の発生源の演出イベント（発揮時点で公開済み）" },
    { role: "*", path: "events[].cardIds[]", reason: "効果で公開（オープン・提示）したカードの演出イベント（公開済み）" },
    { role: "*", path: "magicIdsUsedThisTurn.self[]", reason: "このターンに使用したマジックの記録（公開情報）" },
    { role: "*", path: "magicIdsUsedThisTurn.opp[]", reason: "このターンに使用したマジックの記録（公開情報）" },
    { role: "*", path: "battle.usedMagicCardIds.p1[]", reason: "このバトルで使用したマジックの記録（公開情報。【光芒】が読む）" },
    { role: "*", path: "battle.usedMagicCardIds.p2[]", reason: "このバトルで使用したマジックの記録（公開情報。【光芒】が読む）" },
    { role: "*", path: "timedEffects[].sourceCardId", reason: "盤面に効いている期間つき効果の発生源（公開情報）" },
    { role: "*", path: "players.self.turnVirtualInstances[].cardId", reason: "解決済みマジック・バースト等の仮想発生源（公開情報）" },
    { role: "*", path: "players.opp.turnVirtualInstances[].cardId", reason: "解決済みマジック・バースト等の仮想発生源（公開情報）" },
    { role: "*", path: "players.self.battleVirtualInstances[].cardId", reason: "バトル中の解決済みマジック・バースト等の仮想発生源（公開情報）" },
    { role: "*", path: "players.opp.battleVirtualInstances[].cardId", reason: "バトル中の解決済みマジック・バースト等の仮想発生源（公開情報）" },
    { role: "*", path: "players.self.gameVirtualInstances[].cardId", reason: "ゲーム中の解決済み効果の仮想発生源（公開情報）" },
    { role: "*", path: "players.opp.gameVirtualInstances[].cardId", reason: "ゲーム中の解決済み効果の仮想発生源（公開情報）" },
    { role: "*", path: "players.self.deckTopFaceUpCardId", reason: "効果でデッキの上に表向きで置かれたカード（両者に見える公開情報）" },
    { role: "*", path: "players.opp.deckTopFaceUpCardId", reason: "効果でデッキの上に表向きで置かれたカード（両者に見える公開情報）" },
    { role: "*", path: "players.self.deckFaceUpCards[].cardId", reason: "効果でデッキに表向きで置かれたカード（両者に見える公開情報）" },
    { role: "*", path: "players.opp.deckFaceUpCards[].cardId", reason: "効果でデッキに表向きで置かれたカード（両者に見える公開情報）" },
    { role: "*", path: "players.self.peekedOpponentDeckTopCardId", reason: "効果で確認した相手のデッキトップ（見た本人 self の view にだけ返す）" },
    { role: "*", path: "players.self.peekedOpponentBurstCardId", reason: "効果で確認した相手の伏せバースト（見た本人 self の view にだけ返す）" },
    { role: "*", path: "players.self.peekedOpponentCardIds[]", reason: "効果で確認した相手の手札（見た本人 self の view にだけ返す）" },
    { role: "*", path: "pendingChoice.sourceCardId", usedMagicOnly: true, reason: "使用中のマジック（magicIdsUsedThisTurn に載った公開済みカード）の発生源表示" },
    { role: "選ぶ人", path: "pendingChoice.cardIds[]", reason: "デッキから選ぶ効果（cardZone:\"deck\"）で選ぶ本人にだけ渡す候補一覧" },
    { role: "選ぶ人", path: "cardPick.cards[].cardId", reason: "カードから選ぶ欄の候補（デッキから選ぶ・見た相手の手札）。選ぶ本人にだけ渡る。裏向きのまま選ぶ相手の手札は null になる（part1972）" },
    { role: "選ぶ人", path: "pendingChoice.action.ownCardId", actionType: "openBothSummonStep", reason: "openBothSummonStep で両者のデッキトップをすでに表向きに公開済みのカード" },
    { role: "選ぶ人", path: "pendingChoice.action.oppCardId", actionType: "openBothSummonStep", reason: "openBothSummonStep で両者のデッキトップをすでに表向きに公開済みのカード" },
    { role: "選ぶ人", path: "pendingChoice.effectCostPay.sourceCardId", actionType: "openBothSummonStep", reason: "openBothSummonStep で公開済みカードの支払い対象" },
    { role: "選ぶ人", path: "pendingChoice.action.cardId", actionType: "revealApplyOne", reason: "配置・召喚が決まったカードのコア数を選ぶ待ちで、選ぶ本人にだけ渡る（BS42-063 の手札ネクサス配置。相手視点は maskPendingChoiceForOpponent で action ごと落とす）" },
    { role: "選ぶ人", path: "pendingChoice.effectCostPay.sourceCardId", actionType: "revealApplyOne", reason: "同上（配置・召喚するカードの支払い対象。相手視点には effectCostPay ごと届かない）" },
    { role: "選ぶ人", path: "pendingChoice.action.cardId", actionType: "useMagicCard", reason: "自分で選んで使うと決めた自分の手札のマジックの、コストの支払い待ち（BS52-RV005）。選ぶ本人にだけ渡り、相手視点は maskPendingChoiceForOpponent で action ごと落とす" },
    { role: "選ぶ人", path: "pendingChoice.effectCostPay.sourceCardId", actionType: "useMagicCard", reason: "同上（支払い対象。相手視点には effectCostPay ごと届かない）" },
    { role: "選ぶ人", path: "pendingChoice.effectCostPay.decline.magicReturn.cardId", actionType: "useMagicCard", reason: "同上（支払いをやめたとき手札に戻すカード）" },
    { role: "選ぶ人", path: "pendingChoice.sourceCardId", actionType: "useMagicCard", reason: "同上（支払い画面に出す発生源）" },
    { role: "選ぶ人", path: "pendingChoice.action.done[]", actionType: "moveCards", reason: "オープンした（両者に見えた）カードから1枚ずつデッキの下へ戻している途中の記録（CB06-058）。選ぶ本人にだけ渡り、相手視点は action ごと落とす" },
    { role: "選ぶ人", path: "pendingChoice.orderPick.cardIds[]", actionType: "keepAndReturnRest", reason: "keepAndReturnRest（BS43-X04・Q7044）でデッキの下に戻すことが確定した相手の手札・裏向きの手元の内容を確認しながら順番を選ぶ待ちで、選ぶ本人にだけ渡る。指定する段階ではどちらも裏面で cardId は送らない（Q7046・#2555）" },
]

const other = (p: PlayerId): PlayerId => (p === "p1" ? "p2" : "p1")

// 見る人にとって隠れているカード（同じ番号が見える所にもあるものは除く）
function hiddenFor(s: GameState, v: PlayerId): Set<string> {
    const me = s.players[v]
    const op = s.players[other(v)]
    // デッキは目印の付いたものだけ見る：場からデッキへ戻ったカードは、見えていた時の番号のままなので漏れではない。
    // 相手の手札と伏せたバーストは目印が無くても見る（火入れが場面を作ったあとに手札へ足すカードには目印が付かない）
    const hid = new Set<string>([...op.hand, ...op.tegamotoFaceDown, ...[...op.deck, ...me.deck].filter((id) => id.endsWith("~h"))])
    if (op.burst && op.burstRevealedCardId !== op.burst) hid.add(op.burst)
    for (const x of [...op.field.spirits, ...op.field.ultimates]) {
        for (const u of x.underCards ?? []) hid.add(u)
    }
    const vis = [
        ...me.hand,
        ...me.tegamotoFaceDown,
        ...me.trashCards,
        ...op.trashCards,
        ...me.tegamoto,
        ...op.tegamoto,
        ...me.excludedCards,
        ...op.excludedCards,
        ...me.kimeraCards,
        ...op.kimeraCards,
        ...(s.revealedCards?.cardIds ?? []),
        // この選択の間にオープンされ、手札などへ動いたカード。二人とも見ているので、行き先の印つきで両方に見せる（part2090）
        ...(s.revealedCards?.taken ?? []).map((t) => t.cardId),
        me.burst ?? "",
    ]
    for (const p of [me, op]) {
        for (const z of Object.values(p.field)) {
            // 煌臨元カードは表向きに重なっている公開情報（同じ番号が手札・デッキにあっても漏れではない）
            for (const i of z as { cardId: string; underCards?: string[]; kourinOrigins?: string[] }[]) vis.push(i.cardId, ...(i.kourinOrigins ?? []))
        }
    }
    for (const u of me.field.spirits.flatMap((x) => x.underCards ?? [])) vis.push(u)
    for (const id of vis) hid.delete(id)
    return hid
}

function walk(o: unknown, path: string, hid: Set<string>, hit: (p: string, id: string) => void): void {
    if (typeof o === "string") {
        if (hid.has(o)) hit(path, o)
        return
    }
    if (Array.isArray(o)) {
        for (const x of o) walk(x, `${path}[]`, hid, hit)
        return
    }
    if (o && typeof o === "object") {
        for (const [k, x] of Object.entries(o)) walk(x, path ? `${path}.${k}` : k, hid, hit)
    }
}

function normalizeViewerPath(path: string, viewer: PlayerId): string {
    const opp = other(viewer)
    return path
        .replace(new RegExp(`^(players|magicIdsUsedThisTurn)\\.${viewer}\\b`), "$1.self")
        .replace(new RegExp(`^(players|magicIdsUsedThisTurn)\\.${opp}\\b`), "$1.opp")
}

function isUsedMagic(s: GameState, cardId: string): boolean {
    return (
        s.magicIdsUsedThisTurn?.p1?.includes(cardId) === true ||
        s.magicIdsUsedThisTurn?.p2?.includes(cardId) === true
    )
}

function isAllowed(
    s: GameState,
    role: "選ぶ人" | "待つ人" | "待ちなし",
    normPath: string,
    actionType: string | undefined,
    cardId: string,
): boolean {
    return ALLOWED_LEAK_PATHS.some(
        (rule) =>
            (rule.role === "*" || rule.role === role) &&
            rule.path === normPath &&
            (rule.actionType === undefined || rule.actionType === actionType) &&
            (rule.usedMagicOnly !== true || isUsedMagic(s, cardId)),
    )
}

// 隠れたカードを同じ中身の別番号に差し替える（場やトラッシュに同じ番号があると漏れが見えないため）
function tag(id: string): string {
    if (id.endsWith("~h")) return id
    const t = `${id}~h`
    if (!CARD_DB.has(t)) CARD_DB.set(t, { ...getCard(id), cardId: t })
    return t
}

export function runLeakCheck(shard?: { index: number; total: number }): void {
    const t0 = Date.now()
    const leaks = new Map<string, { n: number; ex: string }>()
    let checks = 0
    const checkedAfter = new Set<string>()

    const check = (s: GameState, ctxLabel: string, when: string): void => {
        for (const v of ["p1", "p2"] as PlayerId[]) {
            checks++
            const hid = hiddenFor(s, v)
            if (hid.size === 0) continue
            const view = viewFor(s, { kind: "player", pid: v }) as unknown as Record<string, unknown>
            delete view["log"]
            walk(view, "", hid, (p, id) => {
                const pc = s.pendingChoice
                const role: "選ぶ人" | "待つ人" | "待ちなし" = pc ? (pc.pid === v ? "選ぶ人" : "待つ人") : "待ちなし"
                const normPath = normalizeViewerPath(p, v)
                const actionType = p.startsWith("pendingChoice") ? pc?.action?.type : undefined
                if (isAllowed(s, role, normPath, actionType, id)) return
                const key = `${role} ${normPath} ${actionType ?? ""}`.trim()
                const e = leaks.get(key)
                if (e) e.n++
                else leaks.set(key, { n: 1, ex: `${ctxLabel} ${when} ${id} ${getCard(id).name}` })
            })
        }
        // 観戦者（手札は両方とも見せていない）。どちらかの対戦者から隠れているカードは全部隠れる。
        // 許す道すじは「待つ人」と同じだが、本人にだけ返す peeked* は観戦者には許さない
        checks++
        const hid = new Set([...hiddenFor(s, "p1"), ...hiddenFor(s, "p2")])
        const view = viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] }) as unknown as Record<string, unknown>
        delete view["log"]
        walk(view, "", hid, (p, id) => {
            const normPath = normalizeViewerPath(p, "p1")
            if (!normPath.includes(".peeked") && isAllowed(s, s.pendingChoice ? "待つ人" : "待ちなし", normPath, undefined, id)) return
            const key = `観戦者 ${normPath}`
            const e = leaks.get(key)
            if (e) e.n++
            else leaks.set(key, { n: 1, ex: `${ctxLabel} ${when} ${id} ${getCard(id).name}` })
        })
    }

    const r = fireAll(
        {
            setup: (s) => {
                s.interactiveTargets = true
                for (const p of [s.players.p1, s.players.p2]) {
                    p.hand = p.hand.map(tag)
                    p.deck = p.deck.map(tag)
                    if (p.burst) p.burst = tag(p.burst)
                    // 場面の土台では空なので、裏向きの手元を選ばせる効果が漏れても見えなかった（BS48-X02 の除外4枚が払える枚数を置く）
                    p.tegamotoFaceDown = [...p.tegamotoFaceDown, ...p.deck.splice(-4)].map(tag)
                }
            },
            // 画面のデータを作るのが重いので、選択待ちの間は毎回、それ以外はカード1枚につき最初の1回だけ調べる
            onFire: ({ card, label }, s, when) => {
                if (when !== "after" || checkedAfter.has(card.cardId)) return
                checkedAfter.add(card.cardId)
                check(s, `${card.cardId} ${label}`, when)
            },
            onPending: ({ card, label }, s) => check(s, `${card.cardId} ${label}`, "選択待ち"),
        },
        shard,
    )

    const elapsedMs = Date.now() - t0
    const shardTag = shard ? ` [${shard.index}/${shard.total}]` : ""
    for (const [k, e] of [...leaks].sort((a, b) => b[1].n - a[1].n)) {
        assert(false, `非公開カードの漏れ${shardTag}: ${k}（${e.n}件、例: ${e.ex}）`)
    }
    assert(leaks.size === 0, `全カード火入れ${shardTag}で非公開カードの漏れなし（発火${r.fired}回・検査${checks}回・${elapsedMs}ms）`)
}
