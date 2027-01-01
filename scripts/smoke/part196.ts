// smoke パート196（effectGrant：付与された効果が、付与先で実際に働くか）
//
// `kind:"effectGrant"` は「自分の系統◯◯のスピリットすべてに“『△△時』〜する”という効果を与える」。
// **付与先のスピリットの誘発を撃たないと一度も働かない**ため、
// カバレッジで「盤面にあるのに一度も適用されていない」と出ていた（8件）。
//
// ここでは付与元と付与先を並べ、**付与前には起きず、付与後には起きる**ことを盤面の変化で確かめる。
// 付与される action は draw / selfBuff / exhaust など様々なので、
// 「何が起きるか」ではなく「**付与によって盤面が動くこと**」を共通の物差しにしている。
import { assert, createGame, createInstance, effectiveBp, enableSoulCore, placeBurst, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { fireTrigger, resolveAction, spiritHasKeyword } from "../../server/src/logic/EffectModules"
import type { Color } from "../../server/src/type"
import { loadAllCards } from "../../data/loadCards"

interface CardRow {
    effect: string
    cardId: string
    name: string
    type?: string
    cost?: number
    colors?: string[]
    family?: string[]
    team?: string[]
    effects?: Record<string, unknown>[]
    levels?: { cores: number; bp: number }[]
}
const CARDS = loadAllCards() as unknown as CardRow[]
const coresFor = (c: CardRow, level: number): number => c.levels?.[level - 1]?.cores ?? 1
function activeLevel(c: CardRow, entry: Record<string, unknown>): number {
    const levels = entry["levels"] as number[] | null
    if (levels && levels.length > 0) return Math.max(...levels)
    return c.levels?.length ?? 1
}

function base(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}
function put(s: GameState, pid: PlayerId, card: CardRow, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(card.cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, card: CardRow, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(card.cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 付与される action が指定している系統を集める（コストに使う駒を用意するため）
function collectFamilies(node: unknown, acc: Set<string>): void {
    if (Array.isArray(node)) {
        for (const v of node) collectFamilies(v, acc)
        return
    }
    if (node === null || typeof node !== "object") return
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (/family/i.test(k)) {
            if (typeof v === "string") acc.add(v)
            else if (Array.isArray(v)) for (const x of v) if (typeof x === "string") acc.add(x)
        }
        collectFamilies(v, acc)
    }
}

// 盤面が動いたかを測る物差し（付与される action の種類に依存しない）
function snapshot(s: GameState): string {
    const parts: string[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        parts.push(
            `${p.hand.length}/${p.deck.length}/${p.trashCards.length}/${p.reserve}/${p.trashCores}/${p.life}/${p.field.spirits.length}`,
        )
        // **インスタンスの中身まで**見る。印を付けるだけの効果
        // （treatAsUnblockedIfBlockerLevel1 等）は BP もコアも動かさないため
        for (const sp of p.field.spirits) parts.push(`${effectiveBp(s, pid, sp)}:${JSON.stringify(sp)}`)
    }
    // バトルに付く印（「ブロックされなかったものとして扱う」等）も見る
    parts.push(JSON.stringify(s.battle))
    parts.push(JSON.stringify(s.timedEffects))
    return parts.join("|")
}

console.log("=== パート196：effectGrant で付与された効果が、付与先で働く ===")
{
    const sources = CARDS.filter((c) => (c.effects ?? []).some((e) => e["kind"] === "effectGrant"))
    assert(sources.length > 0, "effectGrant を持つカードが実データにある")
    let checked = 0
    for (const src of sources) {
        for (const entry of (src.effects ?? []).filter((e) => e["kind"] === "effectGrant")) {
            const granted = entry["granted"] as Record<string, unknown> | undefined
            const trigger = granted?.["trigger"] as string | undefined
            const keywordBody = granted?.["keywordBody"] as string | undefined
            if (!trigger) continue
            // 【合体時】の付与（BS19-033）は付与元を合体させる場面が要るので、この総当たりでは組まない（part734 が見る）
            if (entry["whileCombined"] === true) continue
            // 付与先がアルティメットだけの付与（SD28-003）は、ここではスピリットしか付与先に組まないので飛ばす（part1128 が見る）
            const fltKinds = (entry["filter"] as { kinds?: string[] } | undefined)?.kinds
            if (fltKinds !== undefined && !fltKinds.includes("spirit")) continue
            // 神話ブレイヴとの合体が条件の付与（SD48-004）は、ここでは合体させないので飛ばす（part2212 が見る）
            if ((entry["filter"] as { combinedWithSagaBrave?: boolean } | undefined)?.combinedWithSagaBrave === true) continue
            // 付与先の絞り込みは**系統だけではない**（名前・色・キーワードもある）。
            // どれか1つでも見落とすと、その付与は永久に働かない
            const fam = entry["familyFilter"]
            const wantFams = typeof fam === "string" ? [fam] : Array.isArray(fam) ? (fam as string[]) : []
            const wantName = entry["nameIncludes"] as string | undefined
            const colorFilter = entry["colorFilter"]
            const wantColors = typeof colorFilter === "string" ? [colorFilter] : Array.isArray(colorFilter) ? (colorFilter as string[]) : []
            const wantKeyword = entry["keywordFilter"] as string | undefined
            // filter（TargetFilter。BS22-X06）は系統・コスト下限だけ読む（合体していないことは、ここでは合体させないので常に満たす）
            const flt = entry["filter"] as { family?: string | string[]; cost?: { min?: number }; hasSpiritSoul?: boolean; team?: string; nameContains?: string | string[] } | undefined
            const fltFams = typeof flt?.family === "string" ? [flt.family] : (flt?.family ?? [])
            const fltNames = typeof flt?.nameContains === "string" ? [flt.nameContains] : (flt?.nameContains ?? [])
            const grantees = CARDS.filter(
                (c) =>
                    c.type === "spirit" &&
                    c.cardId !== src.cardId &&
                    // 付与元がいないときに何も起きないことも見るので、同じ誘発を自分で持つ個体は選ばない
                    (flt?.team === undefined || ((c.team ?? []).includes(flt.team) && !(c.effects ?? []).some((e2) => e2["trigger"] === trigger))) &&
                    (flt?.hasSpiritSoul !== true || c.effect.includes("【スピリットソウル：")) &&
                    (wantFams.length === 0 || wantFams.some((f) => (c.family ?? []).includes(f))) &&
                    (wantName === undefined || c.name.includes(wantName)) &&
                    (wantColors.length === 0 || wantColors.some((col) => (c.colors ?? []).includes(col))) &&
                    fltFams.every((f) => (c.family ?? []).includes(f)) &&
                    (fltNames.length === 0 || (fltNames.some((n) => c.name.includes(n)) && !(c.effects ?? []).some((e2) => e2["trigger"] === trigger))) &&
                    (c.cost ?? 0) >= (flt?.cost?.min ?? 0) &&
                    // keywordBody の付与は、そのキーワードを元から持つ個体には付かない（仕様）ので、持たない個体を選ぶ
                    (keywordBody === undefined ||
                        !(c.effects ?? []).some((e2) => (e2["kind"] === "keyword" || e2["kind"] === "triggered") && e2["keyword"] === keywordBody)) &&
                    (wantKeyword === undefined ||
                        (c.effects ?? []).some((e2) => e2["kind"] === "keyword" && e2["keyword"] === wantKeyword)),
            )
            // 付与元がいないときに何も起きないことも見るので、同じ誘発を自分で持たない個体を優先する
            const hasSameTrigger = (c: (typeof CARDS)[number]): boolean => (c.effects ?? []).some((e2) => e2["trigger"] === trigger)
            const grantee = grantees.find((c) => !hasSameTrigger(c)) ?? grantees[0]
            if (!grantee) continue

            const level = activeLevel(src, entry)
            const s = base(`grant-${src.cardId}-${String(entry["id"])}`)
            const target = put(s, "p1", grantee, coresFor(grantee, grantee.levels?.length ?? 1))
            // 相手に2体（うち1体は疲労状態）。「疲労状態の相手を破壊する」ような
            // 付与効果が空振りしないように
            // 相手の駒は**コスト3以下**を**Lv1**で置く：付与される効果には
            // 「ブロックしたスピリットのコストが3以下なら」「ブロッカーがLv1なら」という
            // 条件を持つものがあり、大きい駒だと永久に条件を満たさない
            const foe = CARDS.find((c) => c.type === "spirit" && (c.effects ?? []).length === 0 && (c.cost ?? 99) <= 3)
                ?? CARDS.find((c) => c.type === "spirit" && (c.effects ?? []).length === 0)!
            put(s, "p2", foe, coresFor(foe, 1))
            put(s, "p2", foe, coresFor(foe, 1)).isRested = true
            // 自分側にも、コストに使える駒を用意する:
            //   - ネクサス1つ（「自分のネクサスを疲労させることで〜」）
            //   - 付与される action が系統を指定していれば、その系統のスピリット
            //     （「系統：地竜を疲労させることで〜」）
            const anyNexus = CARDS.find((c) => c.type === "nexus")!
            putNexus(s, "p1", anyNexus, coresFor(anyNexus, 1))
            const actFams = new Set<string>()
            collectFamilies(granted?.["action"], actFams)
            for (const f of actFams) {
                const helper = CARDS.find((c) => c.type === "spirit" && (c.family ?? []).includes(f))
                if (helper) put(s, "p1", helper, coresFor(helper, helper.levels?.length ?? 1))
            }
            // 付与先は疲労状態にしておく（「〜することで回復する」系は、回復状態だと何も変わらない）
            target.isRested = true
            // バトルを成立させる（バトル中でないと印が付かない付与効果のため）。
            // **『ブロック時』の付与は自分がブロック側**なので、そのときだけ向きを入れ替える
            // （向きが逆だと「ブロックした相手のコストが3以下なら」のような条件が読めない）
            const grantedAction = granted?.["action"] as Record<string, unknown> | undefined
            const blockSide = trigger === "onBlock"
            const foeInst = s.players.p2.field.spirits[0]?.instanceId ?? null
            // directAttack（指定アタック：SD33-X01【走破】等）はブロック宣言前（blockerInstanceId === null）の『アタック時』にしか立てられない
            s.battle = blockSide
                ? {
                      attackerInstanceId: foeInst ?? target.instanceId,
                      blockerInstanceId: target.instanceId,
                      directed: false,
                  }
                : {
                      attackerInstanceId: target.instanceId,
                      blockerInstanceId: grantedAction?.["type"] === "directAttack" ? null : foeInst,
                      directed: false,
                  }
            refreshLevelAsOverrides(s)
            // 「【暴風】で疲労させた相手を戻す」付与（ヤツノカンゾウ）は、付与先の【暴風】で疲労させた記録が要る
            const grantedFilter = grantedAction?.["filter"] as Record<string, unknown> | undefined
            if (grantedAction?.["type"] === "return" && grantedAction["to"] === "hand" && grantedFilter?.["bofuExhausted"] !== undefined && foeInst) {
                s.bofuExhaustedThisBattle = [{ pid: "p2", instanceId: foeInst, bofuSourceInstanceId: target.instanceId }]
            }
            // 【起導】の付与（P15-20-1）は、付与先にソウルコアを置き、条件に合う Sバーストを1枚セットする
            if (keywordBody === "kido") {
                enableSoulCore(s)
                s.players.p1.soulCore = { zone: "instance", instanceId: target.instanceId }
                target.soulCoreOn = true
                const thenAct = (grantedAction?.["type"] === "pay" ? grantedAction["then"] : grantedAction) as Record<string, unknown> | undefined
                const burstColor = (thenAct?.["filter"] as Record<string, unknown> | undefined)?.["color"]
                const wantBurstColors = typeof burstColor === "string" ? [burstColor] : Array.isArray(burstColor) ? (burstColor as string[]) : []
                const sBurst = CARDS.find(
                    (c) =>
                        (wantBurstColors.length === 0 || wantBurstColors.some((col) => (c.colors ?? []).includes(col))) &&
                        (c.effects ?? []).some((e2) => e2["kind"] === "burst" && e2["sBurst"] === true),
                )
                if (sBurst) placeBurst(s, "p1", sBurst.cardId)
            }

            // 付与前：同じ誘発を撃っても何も起きない
            // 役割（アタッカー／ブロッカー）は常に渡す。
            // **対象（バトルの相手）は、付与に condition があるときだけ**渡す：
            //   - condition 付き（「ブロックした相手のコストが3以下なら」）は
            //     fireTrigger が渡す対象を見るので、渡さないと永久に発火しない
            //   - 一方、条件を持たない付与に渡すと「明示ターゲット」扱いになり、
            //     filter に合わない場合にそこで不発になる（藍紫の虚空＝疲労状態のみ破壊）
            const role = trigger === "onBlock" || trigger === "onBlocked" ? "blocker" : "attacker"
            const foeId = granted?.["condition"] !== undefined ? s.players.p2.field.spirits[0]?.instanceId : undefined
            // onDestroy の付与（BS14-032）は、破壊時点で決めた「アタッカーだったか」を引数で運ぶ。
            // この総当たりの作ったバトルでは付与先がアタッカーなので、真を渡す
            const wasAttacker = (trigger === "onDestroy" || trigger === "onBattleEnd") && s.battle?.attackerInstanceId === target.instanceId
            // 『相手によるこのスピリットの破壊時』の付与（BS30-028-1）は、破壊時点で決めた
            // 「相手によって破壊されたか」を引数で運ぶ。この場面では相手による破壊として真を渡す
            const byOpponent = granted?.["condition"] === "selfDestroyedByOpponent" ? true : undefined
            const before = snapshot(s)
            fireTrigger(s, "p1", target, trigger as never, role, foeId, undefined, byOpponent, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, wasAttacker)
            const afterNoGrant = snapshot(s)

            // 付与元を置いてから、同じ誘発をもう一度撃つ。
            // **マジックは場に置けない**ので、「このターンの間だけ効果を貸す」経路を通す（lentOnly）
            if (src.type === "magic") {
                resolveAction(
                    s,
                    "p1",
                    null,
                    { type: "lendSelfThisTurn" },
                    undefined,
                    (src.colors ?? ["blue"]) as Color[],
                    "magic",
                    undefined,
                    undefined,
                    src.cardId,
                )
            } else if (src.type === "nexus") {
                putNexus(s, "p1", src, coresFor(src, level))
            } else {
                const srcInst = put(s, "p1", src, coresFor(src, level))
                // 「[ソウルコア]が置かれている間」の付与（BS31-044-2）は、付与元にソウルコアを置く
                if ((entry["condition"] as Record<string, unknown> | undefined)?.["selfHasSoulCore"] === true) {
                    enableSoulCore(s)
                    s.players.p1.soulCore = { zone: "instance", instanceId: srcInst.instanceId }
                }
                // 「自分のカウントN以上の間」の付与（BS52-X04）は、カウントをその数にする
                const cond = entry["condition"] as { count?: unknown; atLeast?: number } | undefined
                if (cond?.count === "ownCount") s.players.p1.count = cond.atLeast ?? 0
                // 【封印】中（ソウルコアが自分のライフにある間）の付与（SD33-X01-2）は、ソウルコアをライフに置く
                const soulCoreIn = (entry["condition"] as Record<string, unknown> | undefined)?.["soulCoreIn"] as { whose?: string; zone?: string } | undefined
                if (soulCoreIn?.zone === "life" && soulCoreIn.whose === "own") {
                    enableSoulCore(s)
                    s.players.p1.soulCore = { zone: "life" }
                }
            }
            refreshLevelAsOverrides(s)
            const beforeGrant = snapshot(s)
            fireTrigger(s, "p1", target, trigger as never, role, foeId, undefined, byOpponent, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, wasAttacker)
            const afterGrant = snapshot(s)

            assert(
                hasSameTrigger(grantee) || afterNoGrant === before,
                `${src.name}：付与元がいなければ『${trigger}』を撃っても何も起きない`,
            )
            assert(
                afterGrant !== beforeGrant,
                `${src.name}：付与された『${trigger}』の効果が付与先（${grantee.name}）で働く`,
            )
            checked++
        }
    }
    assert(checked > 0, "effectGrant のエントリを1件以上検証した")
    console.log(`  （検証した effectGrant エントリ: ${checked}件）`)
}
