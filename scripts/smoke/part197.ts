// smoke パート197（fieldEvent：条件を満たした盤面で、実際に発揮するか）
//
// `kind:"fieldEvent"` は「自分のスピリットが召喚されたとき」のような**フィールド全体の誘発**。
// 発揮には条件（誰のターンか・どのフェーズか・主体の系統/色/コスト/キーワード/名前）を
// すべて満たす必要があり、1つでも外すと永久に発揮しない。
// カバレッジで「盤面にあるのに一度も適用されていない」と出ていた9件がまさにそれだった。
//
// ここでは**エントリごとに条件を満たす盤面を組み立てて**撃ち、盤面が実際に動くことを確かめる。
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { nexusInstances } from "../../shared/rules/grandwalker"
import { assert, createGame, createInstance, effectiveBp, enableSoulCore, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { fireFieldEventTriggers, resolveAction, spiritHasKeyword } from "../../server/src/logic/EffectModules"
import { beginMagicUse } from "../../server/src/logic/magic/inUse"
import { decideMagicUsedTriggers, runMagicUsedTriggers } from "../../server/src/logic/magic/usedTriggers"
import { getCard } from "../../server/src/logic/GameState"
import type { Color, Phase } from "../../server/src/type"
import * as fs from "node:fs"
import * as path from "node:path"
import { matchDateFor } from "./matchDateFor"
import { CARDS, pickSubjectCard, type CardRow } from "./subjectCard"

const coresFor = (c: CardRow, level: number): number =>
    (c.levels?.find((l) => l.level === level) ?? c.levels?.[level - 1])?.cores ?? 1
const topLevel = (c: CardRow): number => c.levels?.[c.levels.length - 1]?.level ?? c.levels?.length ?? 1
function activeLevel(c: CardRow, entry: Record<string, unknown>): number {
    const levels = entry["levels"] as number[] | null
    if (levels && levels.length > 0) return Math.max(...levels)
    return topLevel(c)
}

function base(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    runTurnStart(s)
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
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, card: CardRow, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(card.cardId, s.turn, cores)
    placeNexusOnField(s.players[pid], inst)
    refreshLevelAsOverrides(s)
    return inst
}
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
function snapshot(s: GameState): string {
    const parts: string[] = []
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        parts.push(`${p.hand.length}/${p.tegamoto.length}/${p.deck.length}/${p.trashCards.length}/${p.reserve}/${p.trashCores}/${p.life}/${p.field.spirits.length}/${p.field.nexuses.length}`)
        for (const sp of p.field.spirits) parts.push(`${effectiveBp(s, pid, sp)}:${JSON.stringify(sp)}`)
        // ネクサスにコアを置く効果（BSC18-040-2）も盤面の変化として数える
        for (const nx of nexusInstances(p)) parts.push(JSON.stringify(nx))
        // アルティメットの置き場（回復・コアなどの変化を数える。置き場を spirits だけ見ると変化が見えない。CP14-X12-e1）
        for (const ul of p.field.ultimates) parts.push(JSON.stringify(ul))
        // 合体中のブレイヴも数える（合体時の効果の置き先になる）
        for (const br of p.field.combinedBraves) parts.push(JSON.stringify(br))
    }
    parts.push(JSON.stringify(s.battle))
    parts.push(JSON.stringify(s.timedEffects))
    parts.push(String(s.endAttackStepAfterBattle))
    return parts.join("|")
}

console.log("=== パート197：fieldEvent が、条件を満たした盤面で実際に発揮する ===")
{
    const sources = CARDS.filter((c) => (c.effects ?? []).some((e) => e["kind"] === "fieldEvent"))
    assert(sources.length > 0, "fieldEvent を持つカードが実データにある")
    let fired = 0
    const notFired: string[] = []
    for (const src of sources) {
        for (const entry of (src.effects ?? []).filter((e) => e["kind"] === "fieldEvent")) {
            const event = entry["event"] as string
            // 相手のアルティメットがアタックしたとき（CP14-X12-e1）は主体が相手のアルティメット（発生源と同じ置き場の札）
            const subjectCard = event === "opponentUltimateAttacked" ? pickSubjectCard({ subjectFilter: { kinds: ["ultimate"] } }, src.cardId) : (pickSubjectCard(entry, src.cardId) ?? pickSubjectCard(entry, "")) // 系統を持つ札が発生源だけ（CB16-021 テイワズ）なら発生源自身を主体にする
            if (!subjectCard) {
                notFired.push(String(entry["id"]))
                continue
            }

            const s = base(`fe-${src.cardId}-${String(entry["id"])}`)
            s.matchDate = matchDateFor(src.effects) ?? s.matchDate
            // 『相手のターン』条件があれば相手のターンにする
            s.turnPlayer = entry["turn"] === "opponent" ? "p2" : "p1"
            s.phase = (entry["phase"] as Phase | undefined) ?? "attack"

            // 主体を置く側を決める。**「どちらかのスピリットが〜」（any…）で『相手のターン』**なら
            // 主体は相手のスピリット（自分の駒を主体にすると永久に条件を満たさない）
            // subjectSide:"opponent" の「どちらかの〜」（any…）は主体が相手の駒（BS30-023-1）
            const subjectPid: PlayerId =
                // 相手のアルティメットのアタック（CP14-X12-e1）は主体が相手側
                event === "opponentUltimateAttacked" ? "p2" :
                // subjectBlockingSelf（SD29-X01-3）は主体が今のバトルのブロッカー＝相手の駒
                entry["subjectBlockingSelf"] === true ||
                // opponentEffectSummoned は「相手の効果で召喚」までしか表さず、主体の陣営は subjectSide で決まる（CB04-031-1）
                ((event.startsWith("any") || event === "opponentEffectSummoned") && (entry["turn"] === "opponent" || entry["subjectSide"] === "opponent"))
                    ? "p2"
                    : "p1"
            const subjectMaxBp = ((entry["subjectFilter"] ?? {}) as Record<string, unknown>)["maxBp"] as number | undefined
            const subject = put(s, subjectPid, subjectCard, coresFor(subjectCard, subjectMaxBp !== undefined ? 1 : topLevel(subjectCard)))
            // 「疲労したとき」は解決時に主語が疲労状態であることを確かめる（#537）。実際の疲労と同じく、主語を疲労させておく
            if (/Exhausted/.test(event)) subject.isRested = true
            // subjectFilter.summonedBy（【オンステージ】で召喚されたとき等）は主体の召喚経路に合わせる
            const wantSummonedBy = ((entry["subjectFilter"] ?? {}) as Record<string, unknown>)["summonedBy"] as string | undefined
            if (wantSummonedBy !== undefined) subject.summonedBy = wantSummonedBy
            // combineOwnBrave（BSC23-X01-e2）は合体できる自分のブレイヴを場に置き、selfBraveCount（BSC23-X01-e3）は主体にブレイヴを合体させておく
            const entryActJson = JSON.stringify(entry["action"] ?? {})
            if (entryActJson.includes('"type":"combineOwnBrave"')) {
                const braveCard = CARDS.find((c) => c.type === "brave" && (c.effects ?? []).length === 0 && (c.braveCondition?.minCost ?? 0) <= (subjectCard.cost ?? 0))
                if (braveCard) put(s, "p1", braveCard, coresFor(braveCard, 1))
            }
            if (entryActJson.includes('"selfBraveCount"') || ((entry["subjectFilter"] ?? {}) as Record<string, unknown>)["combined"] === true) {
                const braveCard =
                    CARDS.find((c) => c.type === "brave" && (c.effects ?? []).length === 0 && (c.braveCondition?.minCost ?? 0) <= (subjectCard.cost ?? 0)) ??
                    CARDS.find((c) => c.type === "brave")
                if (braveCard) {
                    const brave = createInstance(braveCard.cardId, s.turn, 0)
                    s.players[subjectPid].field.combinedBraves.push(brave)
                    subject.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
                    refreshLevelAsOverrides(s)
                }
            }
            // subjectFilter.hasSoulCore（ソウルコアが置かれている自分のスピリットが〜）は主体の上にソウルコアを置く
            if (((entry["subjectFilter"] ?? {}) as Record<string, unknown>)["hasSoulCore"] === true) {
                enableSoulCore(s)
                subject.soulCoreOn = true
                s.players[subjectPid].soulCore = { zone: "instance", instanceId: subject.instanceId }
            }
            // ライフを減らしておく（「ライフが5になるように置く」系は満タンだと何も起きない）
            s.players.p1.life = 2
            s.players.p2.life = 2
            // 相手に2体（1体は疲労状態）。破壊・疲労・コア除去の対象になる
            // leaveAtLeast 付きのコア除去（BS39-RV030-e2 等）は、残す個数より多くコアが無いと動かない
            const foe = CARDS.find((c) => c.type === "spirit" && (c.effects ?? []).length === 0 && (c.cost ?? 99) <= 3)!
            const leaveMatch = entryActJson.match(/"leaveAtLeast":(\d+)/)
            const foeCores = Math.max(coresFor(foe, 1), leaveMatch ? Number(leaveMatch[1]) + 1 : 1)
            put(s, "p2", foe, foeCores)
            const restedFoe = put(s, "p2", foe, coresFor(foe, 1))
            restedFoe.isRested = true
            // partnerFilter がアルティメット限定（「相手のアルティメットにブロックされたとき」BS31-005-3 等）は、
            // 相手役もアルティメットでないと partnerFilter に合わず永久に発揮しない
            let partnerId: string | undefined
            // 破壊対象が疲労状態限定（BS32-017-2）のときは、誘発に渡す相手も疲労状態の駒にする。
            // 回復状態の駒を渡すと destroy が明示ターゲットとして読み、filter に合わず何も起きない
            // （本番の ownSpiritDestroyed は対象を渡さないので、候補から疲労状態を選ぶ）
            if (JSON.stringify(entry["action"] ?? {}).includes('"type":"destroy"') && JSON.stringify(entry["action"] ?? {}).includes('"rested":true')) {
                partnerId = restedFoe.instanceId
            }
            const partnerKinds = ((entry["partnerFilter"] ?? {}) as Record<string, unknown>)["kinds"] as string[] | undefined
            if (partnerKinds !== undefined && !partnerKinds.includes("spirit") && partnerKinds.includes("ultimate")) {
                const ult = CARDS.find((c) => c.type === "ultimate")
                if (ult) partnerId = put(s, "p2", ult, coresFor(ult, 1)).instanceId
            }
            // action が系統を指定していれば、その駒を自分側にも置く（コスト・対象用）
            const actFams = new Set<string>()
            collectFamilies(entry["action"], actFams)
            let actFamInst: ReturnType<typeof createInstance> | undefined
            for (const f of actFams) {
                const helper = CARDS.find((c) => c.type === "spirit" && (c.family ?? []).includes(f))
                if (helper) {
                    const placed = put(s, "p1", helper, coresFor(helper, topLevel(helper)))
                    actFamInst ??= placed
                    // 手札から召喚する効果は、手札に候補が無いと何も起きない
                    if ((entry["action"] as Record<string, unknown> | undefined)?.["from"] === "hand") s.players.p1.hand.push(helper.cardId)
                    // 手元のみ／トラッシュからも召喚する効果（BSC18-035-3・BS34-X02）は、トラッシュにも候補を置く
                    if ((entry["action"] as Record<string, unknown> | undefined)?.["alsoFrom"] === "trash" || (entry["action"] as Record<string, unknown> | undefined)?.["from"] === "trash") s.players.p1.trashCards.push(helper.cardId)
                }
            }
            // 手札から召喚する効果は、系統指定が無くても手札に候補が無いと何も起きない
            // （初期手札はシャッフル任せで、BSC16-035-e2 が時々「動かなかった」に入っていた）
            const hasHandSummon = (node: unknown): boolean => {
                if (Array.isArray(node)) return node.some(hasHandSummon)
                if (node === null || typeof node !== "object") return false
                const o = node as Record<string, unknown>
                if (o["type"] === "summon" && o["from"] === "hand") return true
                return Object.values(o).some(hasHandSummon)
            }
            if (hasHandSummon(entry["action"])) s.players.p1.hand.push(foe.cardId)
            // 手札のカードを名前で絞る効果（CB04-069-2）は、その名前のスピリットを手札に置く
            const handName = entryActJson.match(/"from":"hand"[^}]*"nameIncludes":"([^"]+)"/)?.[1]
            const named = handName === undefined ? undefined : CARDS.find((c) => c.type === "spirit" && c.name.includes(handName))
            if (named) s.players.p1.hand.push(named.cardId)
            // 手札のカードを効果名で絞る効果（BS53-023-e3「音速」）は、そのキーワードのスピリットを手札に置く（置かないと、配られた手札しだいで動いたり動かなかったりする）
            if (/"from":"hand"[\s\S]*"keywordNameContains":"音速"/.test(entryActJson)) s.players.p1.hand.push("BS53-023")
            // moveCards from:"hand" pick.team（BSC23-032-2）は、そのチームでコスト条件に合うカードを手札に置く
            const teamPick = JSON.stringify(entry["action"] ?? {}).match(/"from":"hand"[^}]*"team":"([^"]+)"/)
            if (teamPick) {
                const maxCost = Number(JSON.stringify(entry["action"] ?? {}).match(/"cost":\{"max":(\d+)\}/)?.[1] ?? 99)
                const cand = CARDS.find((c) => c.type === "spirit" && (c.team ?? []).includes(teamPick[1]!) && (c.cost ?? 99) <= maxCost)
                if (cand) s.players.p1.hand.push(cand.cardId)
            }
            // moveCards from:"hand" pick.costVsEventTarget:"higher"（BSC26-027-1）は、色条件に合う高コストスピリットを手札に置く
            const higherMatch = JSON.stringify(entry["action"] ?? {}).match(/"from":"hand"[\s\S]*"costVsEventTarget":"higher"/)
            if (higherMatch) {
                const colorMatch = JSON.stringify(entry["action"] ?? {}).match(/"color":"([^"]+)"/)
                const wantColor = colorMatch?.[1]
                const cand = CARDS.find((c) => c.type === "spirit" && (c.cost ?? 0) >= 8 && (wantColor === undefined || (c.colors ?? []).includes(wantColor)))
                if (cand) s.players.p1.hand.push(cand.cardId)
            }
            // 手札/手元からバーストをセットする効果は、手札にバースト持ちが無いと払えない
            if (JSON.stringify(entry["action"] ?? {}).includes('"type":"setBurstFromHand"')) {
                const burstCard = CARDS.find((c) => (c.effects ?? []).some((e) => e["kind"] === "burst"))
                if (burstCard) s.players.p1.hand.push(burstCard.cardId)
                if (JSON.stringify(entry["action"] ?? {}).includes('"from":"trash"')) {
                    s.players.p1.trashCores = Math.max(s.players.p1.trashCores, 2)
                }
            }
            // refresh 等の filter.nameContains（CB15-072-e2「W」/「アクセル」/「スカル」）は、その名前を含む自分の疲労スピリットを置く
            const nameContainsMatch = entryActJson.match(/"nameContains":\[?"([^"\]]+)"/)
            if (nameContainsMatch) {
                const namedSpirit = CARDS.find((c) => c.type === "spirit" && c.name.includes(nameContainsMatch[1]!))
                if (namedSpirit) put(s, "p1", namedSpirit, coresFor(namedSpirit, 1)).isRested = true
            }
            const anyNexus = CARDS.find((c) => c.type === "nexus")!
            putNexus(s, "p1", anyNexus, coresFor(anyNexus, 1))
            // 相手のネクサスを破壊する効果（BS31-085-1 等）は相手側にもネクサスを置く
            if (JSON.stringify(entry["action"] ?? {}).includes('"nexus":"only"')) putNexus(s, "p2", anyNexus, coresFor(anyNexus, 1))
            if (entryActJson.includes('"takeGrandwalkerCores"')) {
                const oppGw = CARDS.find((c) => c.nexusKind === "grandwalker" && !(c.effects ?? []).some((e) => e["kind"] === "fieldEvent"))
                if (oppGw) putNexus(s, "p2", oppGw, 5)
            }
            // 【連鎖】の条件（ownColorSymbols）が action にあれば、その色のシンボルを持つ駒を置く
            // （BS30-017-2。条件を満たさないと if が不成立で盤面が動かない）
            const rensaColors = new Set<string>()
            const collectRensaColors = (node: unknown): void => {
                if (Array.isArray(node)) return node.forEach(collectRensaColors)
                if (node === null || typeof node !== "object") return
                for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
                    if (k === "ownColorSymbols" && typeof v === "string") rensaColors.add(v)
                    collectRensaColors(v)
                }
            }
            collectRensaColors(entry["action"])
            for (const color of rensaColors) {
                const helper = CARDS.find((c) => c.type === "spirit" && ((c as { symbol?: string[] }).symbol ?? []).includes(color))
                if (helper) put(s, "p1", helper, coresFor(helper, 1))
            }

            // 発生源を用意する（マジックは場に置けないので「このターンの間だけ貸す」）
            let sourceInst: ReturnType<typeof createInstance> | undefined
            // バトルで発生源として見る個体（合体中のブレイヴが発生源ならホスト）
            let sourceBattleInst: ReturnType<typeof createInstance> | undefined
            if (src.type === "magic") {
                resolveAction(s, "p1", null, { type: "lendSelfThisTurn" }, undefined,
                    (src.colors ?? ["blue"]) as Color[], "magic", undefined, undefined, src.cardId)
            } else if (src.type === "nexus") {
                sourceInst = putNexus(s, "p1", src, coresFor(src, activeLevel(src, entry)))
                sourceBattleInst = sourceInst
            } else if (entry["whileCombined"] === true && src.type === "brave") {
                // 合体時の効果（BS31-082-2 等）は、合体していないと発揮しない。
                // 合体条件のコストを満たす効果なしスピリットをホストにして合体させる。
                // ホストのコア数はブレイヴ側の有効Lvのコア数に合わせる（合体中のLvはホストのコア数で決まる）
                const hostCard = CARDS.find(
                    (c) => c.type === "spirit" && (c.effects ?? []).length === 0 && (c.cost ?? 0) >= (src.braveCondition?.minCost ?? 0),
                )!
                // 【ネクサス合体中】の効果は創界神ネクサスへ合体させる。必要なコア数の条件（SAGA_BRAVE の〔このネクサスにコアN個以上〕）は多めに置いて満たす
                const onGrandwalker = JSON.stringify(entry["hostKinds"]) === '["grandwalker"]'
                const gwHost = CARDS.find((c) => (c as { nexusKind?: string }).nexusKind === "grandwalker" && !(c.effects ?? []).some((e) => e["kind"] === "fieldEvent"))!
                const host = onGrandwalker ? putNexus(s, "p1", gwHost, 9) : put(s, "p1", hostCard, coresFor(src, activeLevel(src, entry)))
                sourceInst = createInstance(src.cardId, s.turn, 0)
                s.players.p1.field.combinedBraves.push(sourceInst)
                host.braveRefs = [{ slot: "single", instanceId: sourceInst.instanceId }]
                // 合体先を回復させる効果は、疲労していないと盤面が変わらず発火を見つけられない（SD48-012）
                const act = entry["action"] as { type?: string; target?: string } | undefined
                if (act?.type === "refresh" && act.target === "self") host.isRested = true
                refreshLevelAsOverrides(s)
                sourceBattleInst = host
            } else {
                sourceInst = put(s, "p1", src, coresFor(src, activeLevel(src, entry)))
                // 発生源自身を回復させる効果（refresh self）は、疲労していないと盤面が変わらず発火を見つけられない（CP14-X12-e1）
                const selfAct = entry["action"] as { type?: string; target?: string } | undefined
                if (selfAct?.type === "refresh" && selfAct.target === "self") sourceInst.isRested = true
                sourceBattleInst = sourceInst
                if (entry["whileCombined"] === true) {
                    // 発生源がスピリット／アルティメット側の合体時も、ブレイヴを合体させないと発揮しない
                    const braveCard = CARDS.find(
                        (c) => c.type === "brave" && (c.effects ?? []).length === 0 && (c.braveCondition?.minCost ?? 0) <= (src.cost ?? 0),
                    )
                    if (braveCard) {
                        const brave = createInstance(braveCard.cardId, s.turn, 0)
                        s.players.p1.field.combinedBraves.push(brave)
                        sourceInst.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
                        refreshLevelAsOverrides(s)
                    }
                }
                if (entry["whileKourin"] === true) {
                    sourceInst.kourinOrigins = [foe.cardId]
                    refreshLevelAsOverrides(s)
                }
            }
            // eventTargetIsSelf（「このスピリットが〜したとき」）は主体が発生源自身でないと発火しない
            // action 内／condition の selfHasSoulCore（発生源にソウルコアが置かれている間〜。BS31-CP01-1）と、
            // 発生源のソウルコアを払う moveSoulCore from:"self"/"field"（BS31-070-2・BS34-015-1）は発生源にソウルコアを置く
            if (sourceInst && (JSON.stringify(entry["action"] ?? {}).includes('"selfHasSoulCore":true') || JSON.stringify(entry["condition"] ?? {}).includes('"selfHasSoulCore":true') || (JSON.stringify(entry["action"] ?? {}).includes('"type":"moveSoulCore"') && (JSON.stringify(entry["action"] ?? {}).includes('"from":"self"') || JSON.stringify(entry["action"] ?? {}).includes('"from":"field"'))))) {
                enableSoulCore(s)
                s.players.p1.soulCore = { zone: "instance", instanceId: sourceInst.instanceId }
                sourceInst.soulCoreOn = true
            } else if (JSON.stringify(entry["action"] ?? {}).includes('"type":"moveSoulCore"')) {
                enableSoulCore(s)
            }
            // condition selfLinedUp（N9・BSC23-032-2）は発生源に並べられた印を付ける
            if (sourceInst && JSON.stringify(entry["condition"] ?? {}).includes('"selfLinedUp":true')) sourceInst.linedUpUntilAttackEnd = true
            // condition ownCoresTotalAtLeast（フィールド/リザーブ/トラッシュのコア合計。BS32-XX01-2）は、足りるだけリザーブに置く
            const coresNeeded = (entry["condition"] as { ownCoresTotalAtLeast?: number } | undefined)?.ownCoresTotalAtLeast
            if (coresNeeded !== undefined) s.players.p1.reserve = Math.max(s.players.p1.reserve, coresNeeded)
            // condition ownFieldNameIncludes（カード名に〜を含む自分の〜がある間。BS46-069-2）は、名前と種別の合うアルティメットを置く
            const nameCond = (entry["condition"] as { ownFieldNameIncludes?: { nameContains: string; kinds: string[] } } | undefined)?.ownFieldNameIncludes
            const nameHolder = nameCond === undefined ? undefined : CARDS.find((c) => c.type === "ultimate" && nameCond.kinds.includes("ultimate") && c.name.includes(nameCond.nameContains))
            if (nameHolder) s.players.p1.field.ultimates.push(createInstance(nameHolder.cardId, 1, 3))
            // placeCores from:"trash"（BS33-060-1）はトラッシュにコアが無いと何も動かない
            if (JSON.stringify(entry["action"] ?? {}).includes('"type":"placeCores"') && JSON.stringify(entry["action"] ?? {}).includes('"from":"trash"')) {
                s.players.p1.trashCores = Math.max(s.players.p1.trashCores, 2)
            }
            // condition soulCoreIn（ソウルコアがリザーブ/トラッシュ/フィールドにある間。BS33-062-1）は、その場所にソウルコアを置く
            const soulIn = (entry["condition"] as { soulCoreIn?: { whose: "own" | "opponent"; zone: "reserve" | "trash" | "field" } } | undefined)?.soulCoreIn
            if (soulIn !== undefined) {
                enableSoulCore(s)
                const scPid: PlayerId = soulIn.whose === "own" ? "p1" : "p2"
                if (soulIn.zone === "field") {
                    const inst = s.players[scPid].field.spirits[0] ?? sourceInst
                    if (inst) {
                        s.players[scPid].soulCore = { zone: "instance", instanceId: inst.instanceId }
                        inst.soulCoreOn = true
                    }
                } else {
                    s.players[scPid].soulCore = { zone: soulIn.zone }
                }
            }
            // action 内の count:"opponentTrashCards"（BS33-XX02-2）は、必要な枚数だけ相手トラッシュにカードを置く
            const oppTrashMatch = JSON.stringify(entry["action"] ?? {}).match(/"count":"opponentTrashCards"[^}]*"atLeast":(\d+)/)
            if (oppTrashMatch) {
                const need = Number(oppTrashMatch[1])
                while (s.players.p2.trashCards.length < need) s.players.p2.trashCards.push(foe.cardId)
            }
            // action 内の ownTrashCards.nameIncludes（CB16-040_B-e2 等）は、div 割り算でも1以上になるよう該当カードを2枚トラッシュに置く
            const ownTrashNames = entryActJson.match(/"ownTrashCards":\{"nameIncludes":\[([^\]]+)\]/)
            if (ownTrashNames) {
                const firstName = ownTrashNames[1]?.match(/"([^"]+)"/)?.[1]
                const cand = firstName ? CARDS.find((c) => c.name.includes(firstName)) : undefined
                if (cand) s.players.p1.trashCards.push(cand.cardId, cand.cardId)
            }
            // 「回復する」効果は発生源が疲労していないと盤面が動かない（BSC16-021-3）
            if (sourceInst && JSON.stringify(entry["action"] ?? {}).includes('"type":"refresh"')) sourceInst.isRested = true
            // ネクサスが発生源で自分のスピリット/アルティメットを回復する効果（BS34-063-1）は、
            // 自分側に疲労したスピリットが無いと盤面が動かない
            if (src.type === "nexus" && JSON.stringify(entry["action"] ?? {}).includes('"type":"refresh"')) {
                const restedOwn = actFamInst ?? s.players.p1.field.spirits[0] ?? put(s, "p1", foe, coresFor(foe, 1))
                restedOwn.isRested = true
            }
            // ソウルコアの置き先そのものを回復させる形（paidDestination。BS32-067-2）は、
            // 置き先になる自分の疲労スピリットが要る
            if (JSON.stringify(entry["action"] ?? {}).includes('"paidDestination":true')) {
                put(s, "p1", foe, coresFor(foe, 1)).isRested = true
            }
            // 主体自身が回復する形（「ブロックされたとき回復する」BSC18-013-3・バトル終了時/勝利時回復 BS34-021-2/025-2）は、主体も疲労させておく
            // （実際のアタック/ブロックでは参加者は疲労している）。コストに removeCores target:"self" がある場合は消滅しないコア数を持たせる
            if ((event === "ownSpiritDeclaredBlock" || event === "ownSpiritBlocked" || event === "ownSpiritBattleEnded" || event === "ownSpiritBattleWon") && JSON.stringify(entry["action"] ?? {}).includes('"type":"refresh"')) {
                subject.isRested = true
                const rmMatch = JSON.stringify(entry["action"] ?? {}).match(/"type":"removeCores"[^}]*"target":"self"[^}]*"count":(\d+)/)
                if (rmMatch) subject.cores = Math.max(subject.cores, Number(rmMatch[1]) + 1)
            }
            if (JSON.stringify(entry["action"] ?? {}).includes('"firstBlockOfTurn":true')) {
                s.blocksThisTurn = 1
            }
            // action 内の ownSpirits.nameIs（BS34-021-2・025-2）は、指定名のカードを自分の場に置く
            const ownNameMatch = JSON.stringify(entry["action"] ?? {}).match(/"ownSpirits":\{[^}]*"nameIs":"([^"]+)"/)
            if (ownNameMatch) {
                const named = CARDS.find((c) => c.name === ownNameMatch[1] && (c.type === "spirit" || c.type === "ultimate"))
                if (named) {
                    const inst = createInstance(named.cardId, s.turn, coresFor(named, 1))
                    if (named.type === "ultimate") s.players.p1.field[fieldZoneOf(inst.cardId)].push(inst)
                    else s.players.p1.field[fieldZoneOf(inst.cardId)].push(inst)
                    refreshLevelAsOverrides(s)
                }
            }
            // selfOnly（「このスピリットが〜したとき」）も主体は発生源自身（eventTargetIsSelf と同じ）。
            // 発生源のソウルコアを払う moveSoulCore from:"self"（BS31-070-2）も、self が発生源でないと払えない
            // （本番の opponentDeckMilled は主体を渡さないので self は発生源になる）。
            // ただし selfMode:"source" は self が発生源に寄るので、主体は出来事の主体のまま（BS32-067-2）
            const fireSubject = (entry["eventTargetIsSelf"] === true || entry["selfOnly"] === true || (entry["selfMode"] !== "source" && JSON.stringify(entry["action"] ?? {}).includes('"type":"moveSoulCore"') && JSON.stringify(entry["action"] ?? {}).includes('"from":"self"'))) && sourceInst !== undefined ? { pid: "p1" as PlayerId, inst: sourceInst } : { pid: subjectPid, inst: subject }
            // soulCorePlaced で主体が発生源自身なら、置かれたソウルコアも発生源の上に置いておく（BS31-008-2）
            if (event === "soulCorePlaced" && entry["selfOnly"] === true && sourceInst !== undefined) {
                enableSoulCore(s)
                s.players.p1.soulCore = { zone: "instance", instanceId: sourceInst.instanceId }
                sourceInst.soulCoreOn = true
            }
            if (/Exhausted/.test(event)) fireSubject.inst.isRested = true
            // 「【マイユニット】で並べたとき」（BSC18）は並べたスピリットを渡す。myUnitPartnerIsSelf は発生源自身、
            // myUnitPartnerFilter は名前（または系統）の合う駒を自分の場に置いてそれを渡す
            let myUnitInfo: { keyword: "myUnit"; myUnitPartners: string[] } | undefined
            if (entry["keywordActivatedFilter"] === "myUnit") {
                const want = entry["myUnitPartnerFilter"] as { nameIncludes?: string; family?: string } | undefined
                const partnerCard = want !== undefined
                    ? CARDS.find((c) => c.type === "spirit" && (want.nameIncludes === undefined || c.name.includes(want.nameIncludes)) && (want.family === undefined || (c.family ?? []).includes(want.family)))
                    : undefined
                const partner = entry["myUnitPartnerIsSelf"] === true ? sourceInst : partnerCard ? put(s, "p1", partnerCard, coresFor(partnerCard, 1)) : undefined
                // 並べた相手を問わない形（BSC18-040-2「【マイユニット】を発揮したとき」）も keyword は渡す
                myUnitInfo = { keyword: "myUnit", myUnitPartners: [(partner ?? subject).instanceId] }
            }
            refreshLevelAsOverrides(s)
            s.battle = {
                // duringSelfAttack（『このスピリットのアタック時』限定）は発生源自身がアタッカー。
                // subjectBlockingSelf（SD29-X01-3）も発生源自身がアタッカーで、主体がそのブロッカー。
                // condition selfInBattle／selfIsAttacking（『このスピリットのバトル時』にマジックを使ったとき等）も発生源自身（合体中のブレイヴならホスト）がアタッカーでないと発揮しない。
                // action に attackingOnly かつ系統指定がある効果はその系統の駒をアタッカーにする
                attackerInstanceId:
                    (entry["duringSelfAttack"] === true ||
                        entry["subjectBlockingSelf"] === true ||
                        entry["condition"] === "selfInBattle" ||
                        entry["condition"] === "selfIsAttacking") &&
                    sourceBattleInst !== undefined
                        ? sourceBattleInst.instanceId
                        : actFamInst !== undefined && JSON.stringify(entry["action"] ?? {}).includes('"attackingOnly":true')
                          ? actFamInst.instanceId
                          : subject.instanceId,
                blockerInstanceId:
                    entry["subjectBlockingSelf"] === true
                        ? subject.instanceId
                        : (partnerId ?? s.players.p2.field.spirits[0]?.instanceId ?? null),
                directed: false,
            }

            // waitingEventSubjects や selfOnly を使う ownNexusDestroyed（BS32-046-1・BS33-067-3）は、破壊待機中のネクサスを用意して渡す
            let waitingNexusInfo: { eventTargetIds: string[]; pendingDestructionOf?: string } | undefined
            if (event === "ownNexusDestroyed" && entry["selfOnly"] === true && sourceInst) {
                sourceInst.waiting = { kind: "destroy", event: "part197-nexus" }
                waitingNexusInfo = { eventTargetIds: [sourceInst.instanceId], pendingDestructionOf: sourceInst.instanceId }
            } else if (event === "ownNexusDestroyed" && JSON.stringify(entry["action"] ?? {}).includes('"waitingEventSubjects"')) {
                const nxCard = CARDS.find((c) => c.nexusKind === "normal")
                const nx = s.players.p1.field.nexuses[0] ?? (nxCard ? putNexus(s, "p1", nxCard, coresFor(nxCard, 1)) : undefined)
                if (nx) {
                    nx.waiting = { kind: "destroy", event: "part197-nexus" }
                    waitingNexusInfo = { eventTargetIds: [nx.instanceId] }
                }
            }

            // ownKourinStacking／ownKourinStacked（#1914）は、stackedPick に合う重ねたカードを渡す。
            // あわせて action の材料（トラッシュから戻す札・コアの置き先の色と体数）を用意する
            let kourinInfo: { kourinCardId: string; kourinKind?: "god" } | undefined
            if (event === "ownKourinStacking" || event === "ownKourinStacked") {
                const sp = (entry["stackedPick"] ?? {}) as Record<string, unknown>
                const stacked = CARDS.find(
                    (c) =>
                        (sp["cardType"] === undefined || c.type === sp["cardType"]) &&
                        (sp["color"] === undefined || (c.colors ?? []).includes(sp["color"] as string)) &&
                        (sp["family"] === undefined || (c.family ?? []).includes(sp["family"] as string)) &&
                        (sp["nameIncludes"] === undefined || c.name.includes(sp["nameIncludes"] as string)) &&
                        (sp["keyword"] !== "kourin" || (c.effects ?? []).some((e) => e["kind"] === "kourin")),
                )
                const kk = entry["kourinKind"] === "god" ? ("god" as const) : undefined
                if (stacked) kourinInfo = { kourinCardId: stacked.cardId, ...(kk !== undefined ? { kourinKind: kk } : {}) }
                const act = (entry["action"] ?? {}) as Record<string, unknown>
                if (act["type"] === "moveCards" && act["from"] === "trash") {
                    const pick = (act["pick"] ?? {}) as Record<string, unknown>
                    const material = CARDS.find(
                        (c) =>
                            (pick["cardType"] === undefined || c.type === pick["cardType"]) &&
                            (pick["color"] === undefined || (c.colors ?? []).includes(pick["color"] as string)) &&
                            (pick["keyword"] !== "kourin" || (c.effects ?? []).some((e) => e["kind"] === "kourin")),
                    )
                    if (material) s.players.p1.trashCards.push(material.cardId)
                }
                if (act["type"] === "placeCores" && act["to"] === "spirit") {
                    const color = ((act["filter"] ?? {}) as Record<string, unknown>)["color"] as string | undefined
                    const targets = typeof act["targets"] === "number" ? act["targets"] : 1
                    if (color !== undefined) {
                        const helper = CARDS.find((c) => c.type === "spirit" && (c.colors ?? []).includes(color) && (c.effects ?? []).length === 0)
                        let have = s.players.p1.field.spirits.filter((x) => (getCard(x.cardId).colors as string[]).includes(color)).length
                        while (helper && have < targets) {
                            put(s, "p1", helper, coresFor(helper, 1))
                            have++
                        }
                    }
                }
            }

            // action 内の opponentTegamotoCards／ownTegamotoCards（BS48-033）は、条件を満たす枚数のスピリットカードを手元に置く
            if (entryActJson.includes('"opponentTegamotoCards"')) {
                while (s.players.p2.tegamoto.filter((id) => getCard(id).type === "spirit").length < 2) s.players.p2.tegamoto.push(foe.cardId)
            }
            if (entryActJson.includes('"ownTegamotoCards"')) {
                while (s.players.p1.tegamoto.filter((id) => getCard(id).type === "spirit").length < 2) s.players.p1.tegamoto.push(foe.cardId)
            }
            const before = snapshot(s)
            // 「自分の効果で相手のスピリットを疲労させたとき」は、疲労させた効果の種別（sourceTypes。省略はスピリット）を渡す
            // opponentUTriggerPlaced は、placedPick に合う札が自分のトラッシュに置かれた場面を組む（BS30-021-2）
            let placedInfo: { uTriggerPlacedCardIds: string[] } | undefined
            if (event === "opponentUTriggerPlaced") {
                const pp = (entry["placedPick"] ?? {}) as Record<string, unknown>
                const placedTypes = (pp["cardType"] as string[] | string | undefined) ?? ["spirit"]
                const placedCard = CARDS.find(
                    (c) =>
                        (Array.isArray(placedTypes) ? placedTypes : [placedTypes]).includes(c.type ?? "") &&
                        (pp["color"] === undefined || (c.colors ?? []).includes(pp["color"] as string)) &&
                        (pp["family"] === undefined || (c.family ?? []).includes(pp["family"] as string)),
                )
                if (placedCard) {
                    s.players.p1.trashCards.push(placedCard.cardId)
                    placedInfo = { uTriggerPlacedCardIds: [placedCard.cardId] }
                }
            }
            // byOpponentOnly／byOpponentEffectOnly／byOpponentSpiritEffectOnly（BS30-012-2 等）は
            // 「相手によって破壊された」材料が無いと発火しない。直接発火の場面でもその材料を渡す
            const destroyCause = (entry["byOpponentOnly"] === true || entry["byOpponentEffectOnly"] === true || entry["byOpponentSpiritEffectOnly"] === true)
                ? { byOpponentEffect: true, bySpiritEffect: true }
                : entry["byOpponentVanishOnly"] === true
                  ? { vanishedByOpponent: true }
                  : entry["byKagemushaEffect"] === true
                    ? { byKagemushaEffect: true }
                    : undefined
            // ownLifeDamaged／ownLifeLost／opponentLifeLost は減ったライフの数を渡す（draw countCounter:"lifeReducedThisEvent" と
            // condition lifeReducedAtLeast が読む。BS24-090・BSC19-042-2・BS31-089-1）。
            // opponentLifeLost の byAttackOnly（BS39-019-3）はアタックによる減少の原因を渡す
            // opponentSpiritBpReachedZero は原因（発生源自身の効果）と「ターンで初めて」の材料を渡す（BSC16-029-2）
            const bpZeroInfo = event === "opponentSpiritBpReachedZero"
                ? { ...(sourceInst ? { sourceInstanceId: sourceInst.instanceId } : {}), firstZeroIds: [fireSubject.inst.instanceId], eventTargetIds: [fireSubject.inst.instanceId] }
                : undefined
            const causeInfo0 = bpZeroInfo ?? (event === "ownLifeDamaged" || event === "ownLifeLost" || event === "opponentLifeLost"
                ? {
                      lifeReduced: 2,
                      ...(entry["byOpponentEffectOnly"] === true
                          ? { lifeLossCause: { pid: "p2" as PlayerId, kind: "effect" as const, sourceType: undefined, sourceInst: null } }
                          : entry["byAttackOnly"] === true
                            ? { lifeLossCause: { pid: "p1" as PlayerId, kind: "attack" as const, sourceType: "spirit" as const } }
                            : {}),
                      ...(entry["sourceTypes"] !== undefined ? { causeType: ((entry["sourceTypes"] as string[])[0] ?? "spirit") as never } : {}),
                  }
                : event === "opponentSpiritExhaustedByOwnSpiritEffect" || (event === "opponentDrewByEffect" && entry["sourceTypes"] !== undefined)
                ? { causeType: ((entry["sourceTypes"] as string[] | undefined)?.[0] ?? "spirit") as never }
                : entry["refreshSourceTypeFilter"] !== undefined
                ? { refreshSourceType: ((entry["refreshSourceTypeFilter"] as string[])[0] ?? "spirit") as never }
                // causedByOwnEffect（自分の効果で疲労したとき。BS32-XX01-2）は、自分のスピリットの効果を原因に渡す
                : entry["causedByOwnEffect"] !== undefined
                  ? { causePid: "p1" as PlayerId, causeType: "spirit" as never }
                // exhaustedBy（BS30-039-1【強襲】で疲労したとき）は疲労の原因を渡す
                : entry["exhaustedBy"] !== undefined
                  ? { cause: entry["exhaustedBy"] as never }
                  : placedInfo)
            const causeInfo1 = destroyCause ? { ...causeInfo0, ...destroyCause } : causeInfo0
            // ownKeywordActivated は発揮したキーワードを渡す（keywordActivatedFilter の絞り込み。BS33-021-2 ソウルドライブ）。
            // cardPick がある節（BS42-012・023・086）は条件に合うカードIDも keywordCardId に渡す
            const kwCardPick = entry["cardPick"] as { color?: string | string[]; family?: string | string[]; cardType?: string | string[] } | undefined
            const kwNeedsSpirit = entryActJson.includes('"onlyEventCard":true') && entryActJson.includes('"type":"summon"')
            const kwCardId = kwCardPick !== undefined
                ? CARDS.find((c) => {
                    const cols = kwCardPick.color === undefined ? null : Array.isArray(kwCardPick.color) ? kwCardPick.color : [kwCardPick.color]
                    const fams = kwCardPick.family === undefined ? null : Array.isArray(kwCardPick.family) ? kwCardPick.family : [kwCardPick.family]
                    const types = kwCardPick.cardType === undefined ? null : Array.isArray(kwCardPick.cardType) ? kwCardPick.cardType : [kwCardPick.cardType]
                    return (
                        (!kwNeedsSpirit || c.type === "spirit") &&
                        (cols === null || cols.some((col) => (c.colors ?? []).includes(col))) &&
                        (fams === null || fams.some((f) => (c.family ?? []).includes(f))) &&
                        (types === null || types.includes(c.type ?? ""))
                    )
                })?.cardId
                : undefined
            if (kwCardId !== undefined && entryActJson.includes('"onlyFrom":"tegamoto"')) {
                s.players.p1.tegamoto.push(kwCardId)
            }
            if (entryActJson.includes('"from":"tegamoto"') && s.players.p1.tegamoto.length === 0) {
                s.players.p1.tegamoto.push(foe.cardId)
            }
            const keywordInfo = entry["keywordActivatedFilter"] !== undefined && entry["keywordActivatedFilter"] !== "myUnit"
                ? { keyword: entry["keywordActivatedFilter"] as never, ...(kwCardId !== undefined ? { keywordCardId: kwCardId } : {}) }
                : undefined
            // ownBurstActivated／opponentBurstActivated の burstColor（条件・if の両方。BS33-025-2）と
            // burstActivatedVia（BS34-065-1）、maxCostAsBurstEvent（BS38-044-2。F17）は発動したバーストの情報を渡す
            const burstCond = entry["condition"] as { burstColor?: string; burstActivatedVia?: "kido"; sourceType?: string; burstIsSBurst?: true } | undefined
            if (burstCond?.burstIsSBurst === true) {
                s.lastBurstActivated = { pid: "p1", cardId: "BS32-007", summoned: false }
            }
            const actionJson = JSON.stringify(entry["action"] ?? {})
            const burstColorOf = burstCond?.burstColor
                ?? (actionJson.match(/"burstColor":"(\w+)"/)?.[1])
            const needsBurstCost = actionJson.includes('"maxCostAsBurstEvent":true')
            const burstInfo =
                burstColorOf !== undefined || burstCond?.burstActivatedVia !== undefined || needsBurstCost
                    ? {
                          ...(burstColorOf !== undefined ? { burstColors: [burstColorOf] as never } : {}),
                          ...(burstCond?.burstActivatedVia !== undefined ? { burstActivatedVia: burstCond.burstActivatedVia } : {}),
                          ...(burstCond?.sourceType !== undefined ? { burstActivatedByType: burstCond.sourceType as never } : {}),
                          ...(needsBurstCost ? { burstCost: 5 } : {}),
                      }
                    : undefined
            const dbe = entry["destroyedByOwnEffect"] as { sourceType?: string; sourceTypes?: string[]; sourceFamily?: string | string[] } | undefined
            const dbeWant = dbe?.sourceTypes?.[0] ?? dbe?.sourceType
            const destroyedByOwnEffectInfo = dbe !== undefined
                ? {
                      byOwnEffect: true as const,
                      ownEffectSourceType: (dbeWant === "accel" ? "spirit" : dbeWant ?? "spirit") as never,
                      ...(dbeWant === "accel" ? { ownEffectUsedVia: "accel", causeUsedVia: "accel" } : {}),
                      ...(dbe.sourceFamily !== undefined
                          ? { ownEffectSourceFamilies: Array.isArray(dbe.sourceFamily) ? dbe.sourceFamily : [dbe.sourceFamily] }
                          : {}),
                  }
                : undefined
            const causeInfo2 = { ...(myUnitInfo ? { ...causeInfo1, ...myUnitInfo } : causeInfo1), ...(keywordInfo ?? {}), ...(burstInfo ?? {}), ...(destroyedByOwnEffectInfo ?? {}) }
            // killerFilter（opponentSpiritDestroyed で破壊した自分の個体を絞る。BS31-085-2）は条件に合う自分の個体を置いて渡す
            let killerInfo: { killerPid: PlayerId; killerInstanceId: string; sourceInstanceId?: string } | undefined
            if (entry["killerFilter"] !== undefined) {
                const kf = entry["killerFilter"] as Record<string, unknown>
                const kCol = kf["color"] as string | undefined
                const kKinds = (kf["kinds"] as string[] | undefined) ?? ["spirit"]
                const killerCard = CARDS.find(
                    (c) => kKinds.includes(c.type ?? "") && (kCol === undefined || (c.colors ?? []).includes(kCol)),
                )
                if (killerCard) {
                    const killerInst = put(s, "p1", killerCard, coresFor(killerCard, 1))
                    killerInfo = { killerPid: "p1", killerInstanceId: killerInst.instanceId }
                }
            }
            if ((entry["killerIsSelf"] === true || entry["bySelfEffectOrBattle"] === true) && sourceInst) {
                // ownSpiritDestroyed 側は破壊の発生源個体（sourceInstanceId）で突合する（BSC24-010-2）
                killerInfo = { killerPid: "p1", killerInstanceId: sourceInst.instanceId, sourceInstanceId: sourceInst.instanceId }
            }
            const paidSoulInfo = JSON.stringify(entry["action"] ?? {}).includes('"paidWithSoulCore":true') ? { paidWithSoulCore: true } : undefined
            // firstSummonOfTurn（そのターンの最初の召喚のときだけ。BS31-091-1）は、その引数を立てて発火する
            const firstSummonInfo = entry["firstSummonOfTurn"] === true ? { firstSummonOfTurn: true } : undefined
            const handPlacedPick = entry["handPlacedPick"] as { nameIncludes?: string } | undefined
            const handPlacedCardId = handPlacedPick !== undefined
                ? CARDS.find((c) => handPlacedPick.nameIncludes === undefined || (c.name ?? "").includes(handPlacedPick.nameIncludes))?.cardId
                : undefined
            const handPlacedInfo = handPlacedCardId !== undefined ? { discardedCardIds: [handPlacedCardId] } : undefined
            const fromHandInfo = entry["fromHandOnly"] === true ? { fromHand: true } : undefined
            const summonedFromInfo = entry["summonedFrom"] !== undefined ? { summonedFrom: entry["summonedFrom"] as never } : undefined
            let vanishInfo: { vanishEvent: string } | undefined
            if (event === "anySpiritVanished" || event === "opponentSpiritVanished") {
                fireSubject.inst.waiting = { kind: "vanish", event: "part197-vanish", levelAtVanish: 1 }
                vanishInfo = { vanishEvent: "part197-vanish" }
            }
            // soulCorePlaced は持ち主・置き先・原因を引数で渡す（soulCorePlacedBy／soulCorePlacedTo／bySelfEffectOnly の絞り込み。BS31-008-2・BSC22-113-1）
            const soulPlacedInfo = event === "soulCorePlaced"
                ? {
                      soulCoreOwnerPid: "p1" as PlayerId,
                      soulCoreTo: (entry["soulCorePlacedTo"] as "instance" | "reserve" | "trash" | undefined) ?? "instance",
                      soulCoreBy: (entry["soulCorePlacedBy"] as "awaken" | "effect" | "manual" | undefined) ?? "effect",
                      ...(entry["bySelfEffectOnly"] === true && sourceInst !== undefined ? { sourceInstanceId: sourceInst.instanceId } : {}),
                  }
                : undefined
            // opponentDeckMilled（BS31-068-2 等）は自分の効果による破棄・破棄カード（milledPick）・発生源（millSourceFilter）を渡す
            let millInfo: { byOwnEffect: true; byOnAttackEffect: true; milledCardIds?: string[]; sourceInstanceId?: string } | undefined
            if (event === "opponentDeckMilled") {
                const mp = entry["milledPick"] as Record<string, unknown> | undefined
                let milledIds: string[] | undefined
                if (mp !== undefined) {
                    const mTypes = mp["cardType"] as string[] | string | undefined
                    const mCard = CARDS.find(
                        (c) =>
                            (mTypes === undefined || (Array.isArray(mTypes) ? mTypes : [mTypes]).includes(c.type ?? "")) &&
                            (mp["color"] === undefined || (c.colors ?? []).includes(mp["color"] as string)) &&
                            (mp["family"] === undefined || (c.family ?? []).includes(mp["family"] as string)),
                    )
                    if (mCard) milledIds = [mCard.cardId]
                }
                let srcId = sourceInst?.instanceId
                if (entry["millSourceFilter"] !== undefined) {
                    const mf = entry["millSourceFilter"] as Record<string, unknown>
                    const mFams = mf["family"] as string[] | string | undefined
                    const mKinds = (mf["kinds"] as string[] | undefined) ?? ["spirit"]
                    const srcCard = CARDS.find(
                        (c) =>
                            mKinds.includes(c.type ?? "") &&
                            (mf["color"] === undefined || (c.colors ?? []).includes(mf["color"] as string)) &&
                            (mFams === undefined || (Array.isArray(mFams) ? mFams : [mFams]).some((f) => (c.family ?? []).includes(f))),
                    )
                    if (srcCard) {
                        const inst = put(s, "p1", srcCard, coresFor(srcCard, 1))
                        inst.isRested = true
                        srcId = inst.instanceId
                    }
                }
                millInfo = {
                    byOwnEffect: true,
                    byOnAttackEffect: true,
                    ...(milledIds !== undefined ? { milledCardIds: milledIds } : {}),
                    ...(srcId !== undefined ? { sourceInstanceId: srcId } : {}),
                }
            }
            // ownMagicUsed／opponentMagicUsed は、本番では発火前に lastMagicUsed が記録され、
            // 使用したマジックと「コストを支払った」ことが引数で渡る（magicPick・paidCostOnly・
            // maxCostLastMagic が読む。BS31-058-2）。magicPick に合う中でコストの高いマジックを使う
            if (event === "ownMagicUsed" || event === "opponentMagicUsed") {
                const mp = (entry["magicPick"] ?? {}) as Record<string, unknown>
                const mpCost = mp["cost"] as number | { min?: number; max?: number } | undefined
                const matchesMagicPick = (c: CardRow): boolean =>
                    (mp["color"] === undefined || (c.colors ?? []).includes(mp["color"] as string)) &&
                    (mp["family"] === undefined || (c.family ?? []).includes(mp["family"] as string)) &&
                    (mp["nameIncludes"] === undefined || [mp["nameIncludes"] as string | string[]].flat().some((n) => (getCard(c.cardId).name).includes(n))) &&
                    (mp["familyAll"] === undefined || (mp["familyAll"] as string[]).every((f) => (c.family ?? []).includes(f))) &&
                    (mpCost === undefined ||
                        (typeof mpCost === "number"
                            ? c.cost === mpCost
                            : (mpCost.min === undefined || (c.cost ?? 0) >= mpCost.min) && (mpCost.max === undefined || (c.cost ?? 99) <= mpCost.max)))
                // magicPick.cardType（BS32-X05-2：スピリットカードをマジックとして使ったとき）は
                // その種別でマジックとして使えるカード（magicAs 持ち）を使う
                const magics = mp["cardType"] !== undefined
                    ? CARDS.filter((c) => c.type === mp["cardType"] && JSON.stringify(c.effects ?? []).includes('"kind":"magicAs"'))
                    : CARDS.filter((c) => c.type === "magic" || JSON.stringify(c.effects ?? []).includes('"kind":"magicAs"'))
                const usedMagic = magics.filter(matchesMagicPick).sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0))[0] ?? magics[0]!
                const caster: PlayerId = event === "ownMagicUsed" ? "p1" : "p2"
                const magicCard = getCard(usedMagic.cardId)
                const magicUseId = beginMagicUse(s, caster, usedMagic.cardId)
                const decision = decideMagicUsedTriggers(s, caster, magicCard, "flash", true, true, true, magicUseId)
                runMagicUsedTriggers(s, caster, magicCard, decision)
            } else {
                const causeInfo3 = killerInfo ? { ...causeInfo2, ...killerInfo } : causeInfo2
                const causeInfo4 = paidSoulInfo ? { ...causeInfo3, ...paidSoulInfo } : causeInfo3
                const causeInfo5 = soulPlacedInfo ? { ...causeInfo4, ...soulPlacedInfo } : causeInfo4
                // ownEffectOpenedDeck は発生源（ブレイヴなら合体先のスピリット）とオープンしたカードのコスト合計を渡す
                const openedInfo = event === "ownEffectOpenedDeck" && sourceInst !== undefined
                    ? { sourceInstanceId: s.players.p1.field.spirits.find((x) => x.braveRefs?.some((r) => r.instanceId === sourceInst!.instanceId))?.instanceId ?? sourceInst.instanceId, openedCostTotal: 99 }
                    : {}
                const causeInfo6 = { ...causeInfo5, ...(millInfo ?? {}), ...openedInfo }
                const causeInfo7 = { ...causeInfo6, ...(firstSummonInfo ?? {}), ...(handPlacedInfo ?? {}) }
                const byAnyEffectInfo = entry["byAnyEffectOnly"] === true ? { causePid: "p2" as const } : undefined
                const byEffectInfo = entry["byEffectOnly"] === true ? { byEffect: true as const } : undefined
                const bySelfSummonInfo = event === "ownSpiritSummoned" && entry["bySelfEffectOnly"] === true && sourceInst !== undefined
                    ? (() => {
                          fireSubject.inst.summonedByEffectSourceId = sourceInst.instanceId
                          return { effectSourceInstanceId: sourceInst.instanceId }
                      })()
                    : undefined
                const summonedTargetInfo = entry["summonedSpiritAsTarget"] === true ? { sourceInstanceId: fireSubject.inst.instanceId } : undefined
                const anyHandInfo = event === "anyHandAdded" ? { gainerPid: "p2" as const, handCountAfter: Math.max(s.players.p2.hand.length, Number(entry["handCountAtLeast"] ?? 1)) } : undefined
                if (event === "anyHandAdded" && anyHandInfo !== undefined) {
                    while (s.players.p2.hand.length < anyHandInfo.handCountAfter) s.players.p2.hand.push("BS01-002")
                }
                const soutenInfo = event === "ownSoutenCombined" && sourceInst !== undefined ? { soutenBraveInstanceId: sourceInst.instanceId } : undefined
                if (event === "ownSoutenCombined") s.players.p1.hand.push("BS01-002")
                const coresGainedInfo = event === "coresGainedFromVoid"
                    ? {
                          gainerPid: (entry["subjectSide"] === "opponent" ? "p2" : "p1") as PlayerId,
                          ...(entry["causedByOwnEffect"] ? { causePid: "p1" as const } : {}),
                          ...(entry["alsoOracle"] === true ? { byOracle: true as const } : {}),
                      }
                    : undefined
                let gwDeployInfo: { nexusKind: "grandwalker"; eventTargetIds: string[] } | undefined
                if (event === "ownNexusDeployed" && entry["nexusKind"] === "grandwalker") {
                    let gw = s.players.p1.field.grandwalkers[0]
                    if (!gw) {
                        gw = createInstance("BS44-X07", s.turn, 1)
                        s.players.p1.field.grandwalkers.push(gw)
                    }
                    gwDeployInfo = { nexusKind: "grandwalker", eventTargetIds: [gw.instanceId] }
                }
                const changeInfo = event === "anyChangeResolved" ? { changeUserPid: (entry["subjectSide"] === "opponent" ? "p2" : "p1") as PlayerId, ...(entry["changePick"] !== undefined ? { changeCardId: "CB15-055" } : {}) } : undefined // CB15-055＝「仮面」「導魔」の【チェンジ】
                const byAttackInfo = event === "ownSpiritReducedLife" && entry["byAttackOnly"] === true ? { byAttack: true as const } : undefined
                const lostInfo = event === "ownHandOrTegamotoLostByOpponentEffect" ? { lostCardIds: ["BS50-044"] } : undefined
                // 《神託》で置いた札（表裏のあるカードと、ふつうのカード1枚ずつ）。効果はトラッシュのこの札を動かす
                const oracleInfo = event === "ownOraclePlaced" ? { oraclePlacedCardIds: ["BS52-057", "BS01-002"] } : undefined
                if (oracleInfo) s.players.p1.trashCards.push(...oracleInfo.oraclePlacedCardIds)
                // ownTrashCardPlaced（C15A-10・CB15-017-e2）は置かれたカードのIDを渡す
                const trashPlacedInfo = event === "ownTrashCardPlaced"
                    ? (() => {
                          const pp = (entry["placedPick"] ?? {}) as { nameIncludes?: string | string[] }
                          const names = typeof pp.nameIncludes === "string" ? [pp.nameIncludes] : Array.isArray(pp.nameIncludes) ? pp.nameIncludes : []
                          const card = CARDS.find((c) => names.length === 0 || names.some((n) => c.name.includes(n)))
                          return card ? { trashPlacedCardIds: [card.cardId] } : undefined
                      })()
                    : undefined
                const causeInfo8 = { ...causeInfo7, ...(event === "opponentSpiritLeftByOwnSpirit" ? { causeFamilies: entry["causeFamilies"] as string[] } : {}), ...(byAttackInfo ?? {}), ...(changeInfo ?? {}), ...(lostInfo ?? {}), ...(oracleInfo ?? {}), ...(trashPlacedInfo ?? {}), ...(fromHandInfo ?? {}), ...(summonedFromInfo ?? {}), ...(vanishInfo ?? {}), ...(waitingNexusInfo ?? {}), ...(byAnyEffectInfo ?? {}), ...(byEffectInfo ?? {}), ...(bySelfSummonInfo ?? {}), ...(summonedTargetInfo ?? {}), ...(anyHandInfo ?? {}), ...(kourinInfo ?? {}), ...(soutenInfo ?? {}), ...(coresGainedInfo ?? {}), ...(gwDeployInfo ?? {}) }
                if (event === "opponentHandAdded" && entry["sourceTypes"] !== undefined) {
                    const st = (entry["sourceTypes"] as string[])[0] ?? "spirit"
                    s.currentEffectSource = { pid: "p2", colors: ["red"], type: st as never, cardId: "BS01-002" }
                }
                if (event === "ownCountIncreased") s.players.p1.count = Math.max(s.players.p1.count, 1)
                fireFieldEventTriggers(s, "p1", event as never, fireSubject, undefined,
                    event === "ownKourinStacking" || event === "ownKourinStacked" ? undefined : partnerId ?? s.players.p2.field.spirits[0]?.instanceId, event === "opponentHandAdded" || event === "anyHandAdded" ? 1 : undefined, causeInfo8)
            }
            // 選択待ちは先頭で解消する（C16A-10：コアの置き先を選ぶ形は、選ばないと盤面が動かない）
            for (let i = 0; i < 20 && s.pendingChoice; i++) {
                const pc = s.pendingChoice
                if (pc.action.type === "noop") {
                    s.pendingChoice = null
                    break
                }
                const a =
                    pc.kind === "option" && pc.options !== undefined && pc.options.length > 0
                        ? { type: "resolveChoice" as const, option: pc.options[0]! }
                        : pc.candidates.length > 0 && pc.kind !== "card"
                          ? { type: "resolveChoice" as const, instanceId: pc.candidates[0]! }
                          : { type: "resolveChoice" as const, cardIndex: pc.cardIndices?.[0] ?? 0 }
                if (handleAction(s, pc.pid, a) !== null) {
                    s.pendingChoice = null
                    break
                }
            }
            if (snapshot(s) !== before) fired++
            else notFired.push(String(entry["id"]))
        }
    }
    console.log(`  （発揮した fieldEvent エントリ: ${fired}件／盤面が動かなかった: ${notFired.length}件）`)
    assert(fired > 0, "fieldEvent のエントリが1件以上発揮した")
    // 動かなかったエントリは基準と比べ、増えたら落とす。組めない場面を黙って飛ばすと、
    // データの移行で発火しなくなっても smoke が全緑のままになる（2026-10-31 に実際に28件）。
    // 基準に足すのは FIRE_BASELINE_UPDATE=1 npx tsx scripts/smoke/part197.ts
    const baselinePath = path.join(__dirname, "..", "..", "data", "fieldevent-fire-baseline.json")
    // 山札・手札の中身で動くかが変わる（createGame のシャッフルは Math.random）ので基準の比較から外す
    const DECK_DEPENDENT = new Set(["BS09-064-e1", "BS12-072-e2"])
    const now = [...new Set(notFired)].filter((id) => !DECK_DEPENDENT.has(id)).sort()
    if (process.env["FIRE_BASELINE_UPDATE"] === "1") {
        // 足すだけにする。1回の実行で「動いた」効果も、手札・山札しだいで次は動かないことがあり、減らすと CI がときどき落ちる
        // （12-16・12-27 に作り直して100件以上消えた）。減らすのは、直したカードの行を手で消す
        const base = [...new Set<string>(JSON.parse(fs.readFileSync(baselinePath, "utf8")))]
        const added = now.filter((id) => !base.includes(id))
        fs.writeFileSync(baselinePath, JSON.stringify([...base, ...added], null, 2) + "\n")
        console.log(`  基準に${added.length}件を足しました（${added.join(" ")}）`)
    } else {
        const base = new Set<string>(JSON.parse(fs.readFileSync(baselinePath, "utf8")))
        const added = now.filter((id) => !base.has(id))
        assert(added.length === 0, `動かなかった fieldEvent が基準より増えていない（増えた: ${added.join(" ")}）`)
        const gone = [...base].filter((id) => !now.includes(id) && !DECK_DEPENDENT.has(id))
        if (gone.length > 0) console.log(`  基準より減った ${gone.length}件（基準を縮められる）: ${gone.join(" ")}`)
    }
}
