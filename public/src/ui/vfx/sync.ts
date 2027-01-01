// リセット・試写・メイン同期エントリポイント
import { keywordSourceName } from "./keywordSource"
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { cardName as displayCardName, tr, trMessage, trText } from "../../../../shared/i18n"
import { battleSides, effectiveBp, findCombatant, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master, onLeaveVfx, restHeldLeave } from "../../renderer"
import { holdDeferredStat, notifyDeferredStats, releaseDeferredStat } from "../deferredStats"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { drawAttackVector, playDrawVfx, playEffectPlateVfx, playRevealCardsVfx, showPhaseRibbon } from "./battle"
import { playBurstActivationVfx, playBurstDiscardVfx, playBurstSetVfx } from "./burst"
import { COLOR_HEX, KEYWORD_VFX_MAP, activeAttackRibbonTimer, snap } from "./common"
import { playCoreFlow, playCoreFlowVfx } from "./coreFlow"
import { playKeywordVfx } from "./keywords"
import { KOURIN_TOTAL_MS, playKourin, playKourinVfx } from "./kourin"
import { COUNT_UP_AFTER_FLIP_MS, KONGEN_TOTAL_MS, REBIRTH_EFFECT_MS, REBIRTH_TOTAL_MS, REBIRTH_TRAVEL_MS, REBIRTH_VANISH_MS, flipTravels, hideRealCardForFlip, holdGap, showFlipStill, playCountUpVfx, playFlipVfx, playKongenKaikiVfx, playRebirth } from "./rebirth"
import { playMagicCastVfx } from "./magic"
import { centerInBoard, ensureLayers, playVfxQueue, resolveAceSpec, stopVfxQueue } from "./queue"
import { playBounceToHandVfx, playDeckMillVfx, playDestroyVfx, playReturnToDeckVfx, playSoulCoreShatterVfx, resolveLeaveOrigin, resolveSoulCoreOrigin } from "./removal"
import { captureCardStates, consumeOwnCoreSpend, playCardStateChangeVfx, pruneOwnCoreSpends } from "./stateChange"
import { playLandingPulse, showAceSummonCutin } from "./summon"
import { playUltimateTriggerVfx } from "./uTrigger"
import { classifyEffectEvent, playAttackDeclaration, playBlockClash, playCardEffectTrigger, playLifeDamageVfx } from "./battle"
import { SignatureSpec } from "./common"
import { isSpectating, sideWord } from "../spectate"
import { PASSIVE_KEYWORDS, detectKeywordFromText } from "./keywords"
import { VfxQueueStep, captureCardRects, cardElementById, collectFieldInstances, currentVfxMode, enqueueVfxSteps, isPcVfxEnabled, primaryColorOf, secondaryColorOf } from "./queue"

// 効果の結果が1行で、場のカードが増えたり減ったりしないもの（ドロー・トラッシュから戻す・BP・回復・疲労・コアの移動など）は軽い効果とし、
// 演出の表示時間を短くする（2026-12-03 ユーザー指摘：処理がほとんど無い効果で待ちすぎる）
const HEAVY_EFFECT_DETAIL = /破壊|消滅|召喚|配置|バースト|トリガー/
function isLightEffectDetail(detail: string | undefined): boolean {
    if (detail === undefined || detail.includes("\n")) return false
    return !HEAVY_EFFECT_DETAIL.test(detail)
}

function pendingChoiceSnapshot(choice: GameView["pendingChoice"]): { key: string | null; isEffect: boolean } {
    if (!choice) return { key: null, isEffect: false }
    return {
        key: `${choice.pid}:${choice.kind}:${choice.prompt}:${choice.selfInstanceId ?? ""}:${choice.sourceCardId ?? ""}`,
        isEffect: choice.effectCostPay === undefined,
    }
}

// 7. リセット・試写・メイン同期エントリポイント
// ---------------------------------------------------------------------------
export function resetBattleVfx(): void {
    stopVfxQueue()
    pruneOwnCoreSpends()
    snap.current = {
        initialized: false,
        turn: 0,
        phase: "",
        logLen: 0,
        fieldIds: new Set(),
        restedIds: new Set(),
        cardStates: new Map(),
        pendingChoiceKey: null,
        pendingChoiceIsEffect: false,
        battleKey: null,
        blockerId: null,
        cardRects: new Map(),
        burstSet: { p1: false, p2: false },
        burstCardId: { p1: null, p2: null },
        burstRevealed: { p1: false, p2: false },
        trashLen: { p1: 0, p2: 0 },
        soulCore: { p1: null, p2: null },
    }
    document.getElementById("pc-vfx-layer")?.remove()
}

export function findSampleCard(ids: string[]): CardData | null {
    for (const id of ids) {
        try {
            return master(id)
        } catch {
            // 次の候補へ
        }
    }
    return null
}

// 表示設定パネル・演出テストパネルから個別再生できるデモ実行関数（実戦と同じ関数で再生する）
export function previewBattleVfx(kind: string): void {
    const layers = ensureLayers()
    if (!layers) return

    // --- 連続自動処理（チェーン順次再生デモ） ---
    if (kind === "chain-magic-destroy") {
        const oppPos = (): { x: number; y: number } => {
            const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
            const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
            return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
        }
        const magicCard = findSampleCard(["BS01-118", "SD01-033", "BS02-093"])
        const destroyedCard = findSampleCard(["BS01-040", "BS01-034", "BS02-025", "SD01-011"])
        const dName = destroyedCard?.name ?? "スケルトン・ヴァイパー"
        playVfxQueue([
            {
                badge: "マジック",
                label: magicCard?.name ?? "フレイムテンペスト",
                detail: "BP3000以下の相手スピリットを破壊",
                tone: "gold",
                holdMs: 1280,
                run: () => playMagicCastVfx(magicCard, magicCard?.name ?? "フレイムテンペスト", "main", true, "on"),
            },
            {
                badge: "破壊",
                label: dName,
                tone: "crimson",
                holdMs: 840,
                derived: true,
                run: () => playDestroyVfx(oppPos(), dName, false),
            },
            {
                badge: "破壊時効果",
                label: dName,
                detail: "デッキから1枚ドローする",
                tone: "purple",
                holdMs: 1240,
                derived: true,
                run: () => playEffectPlateVfx(destroyedCard, dName, "破壊時効果 発揮", false, COLOR_HEX.purple, "デッキから1枚ドローする", oppPos()),
            },
            {
                badge: "ドロー",
                label: "相手 +1枚",
                tone: "blue",
                holdMs: 860,
                derived: true,
                run: () => playDrawVfx(false, 1),
            },
        ])
        return
    }
    if (kind === "chain-summon") {
        const aceCard = findSampleCard(["BS09-X35", "BS01-X01"])
        const revealIds = ["BS01-001", "SD01-033", "BS14-099"]
        playVfxQueue([
            {
                badge: "召喚",
                label: aceCard?.name ?? "超神星龍ジークヴルム・ノヴァ",
                tone: "gold",
                holdMs: 1400,
                run: () => {
                    if (aceCard) {
                        const spec = resolveAceSpec(aceCard, new Set()) ?? { callSign: "Xレア降臨", subtitle: "切り札召喚", accent: "gold" as const }
                        const maxBp = aceCard.levels.length > 0 ? Math.max(...aceCard.levels.map((l) => l.bp)) : null
                        showAceSummonCutin(aceCard, aceCard.colors[0] ?? "red", aceCard.colors[1] ?? "red", maxBp, spec, "あなたの召喚", true)
                    }
                },
            },
            {
                badge: "召喚時効果",
                label: aceCard?.name ?? "超神星龍ジークヴルム・ノヴァ",
                detail: "デッキの上から3枚オープン",
                tone: "gold",
                holdMs: 1200,
                derived: true,
                run: () => playEffectPlateVfx(aceCard, aceCard?.name ?? "超神星龍ジークヴルム・ノヴァ", "召喚時効果 発揮", true, COLOR_HEX.red, "デッキの上から3枚オープン"),
            },
            {
                badge: "オープン",
                label: "デッキから3枚公開",
                tone: "gold",
                holdMs: 1280,
                derived: true,
                run: () => playRevealCardsVfx(revealIds, true),
            },
            {
                badge: "ドロー",
                label: "自分 +2枚",
                tone: "blue",
                holdMs: 840,
                derived: true,
                run: () => playDrawVfx(true, 2),
            },
        ])
        return
    }
    if (kind === "chain-demo") {
        const oppPos = (): { x: number; y: number } => {
            const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
            const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
            return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
        }
        const revealed = findSampleCard(["SD19-001", "BS01-001"])
        const burstCard = findSampleCard(["BS14-X01", "BS16-X01", "SD06-X01"])
        playVfxQueue([
            {
                badge: "Uトリガー",
                label: "アルティメット・ジークフリード（ヒット）",
                tone: "gold",
                holdMs: 2150,
                run: () => playUltimateTriggerVfx(
                    "アルティメット・ジークフリード",
                    6,
                    [{ cardId: revealed?.cardId ?? "BS01-001", cost: revealed?.cost ?? 3, hit: "hit" }],
                    true,
                    "on",
                    false,
                ),
            },
            {
                badge: "破壊",
                label: "要塞皇オーディーン",
                tone: "crimson",
                holdMs: 900,
                derived: true,
                run: () => playDestroyVfx(oppPos(), "要塞皇オーディーン", false),
            },
            {
                badge: "バースト",
                label: burstCard?.name ?? "龍の覇王ジーク・ヤマト・フリード",
                tone: "crimson",
                holdMs: 2100,
                derived: true,
                run: () => playBurstActivationVfx(burstCard, burstCard?.name ?? "龍の覇王ジーク・ヤマト・フリード", false, "on", "red"),
            },
            {
                badge: "ライフ",
                label: "相手ライフ -1",
                tone: "crimson",
                holdMs: 950,
                derived: true,
                run: () => previewBattleVfx("life-opp"),
            },
        ])
        return
    }
    if (kind === "chain-combo") {
        const oppPos = (): { x: number; y: number } => {
            const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
            const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
            return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
        }
        playVfxQueue([
            {
                badge: "神速",
                label: "天帝ホウオウガ（手札から急襲）",
                tone: "green",
                holdMs: 1050,
                run: () => playKeywordVfx("soku", "天帝ホウオウガ", true, "on"),
            },
            {
                badge: "暴風",
                label: "剣王獣ビャク・ガロウ（疲労）",
                tone: "green",
                holdMs: 1000,
                derived: true,
                run: () => playKeywordVfx("bofu", "剣王獣ビャク・ガロウ", true, "on"),
            },
            {
                badge: "手札戻し",
                label: "要塞皇オーディーン",
                tone: "blue",
                holdMs: 950,
                derived: true,
                run: () => playBounceToHandVfx(oppPos(), "要塞皇オーディーン", false),
            },
        ])
        return
    }
    if (kind === "effect-destroy") {
        const card = findSampleCard(["BS01-040", "BS01-034", "BS02-025"])
        playEffectPlateVfx(card, card?.name ?? "スケルトン・ヴァイパー", "破壊時効果 発揮", false, COLOR_HEX.purple, "デッキから1枚ドローする")
        return
    }
    if (kind === "draw-vfx") {
        playDrawVfx(true, 2)
        return
    }
    if (kind === "reveal-vfx") {
        playRevealCardsVfx(["BS01-001", "SD01-033", "BS14-099"], true)
        return
    }
    if (kind === "soul-shatter") {
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        const pos = (myCard ? centerInBoard(myCard) : null)
            ?? resolveSoulCoreOrigin({ zone: "reserve" }, true)
            ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }
        playSoulCoreShatterVfx(pos)
        return
    }
    if (kind === "vfx-oracle" || kind === "vfx-kaihou") {
        const gwEl =
            document.querySelector<HTMLElement>("#my-nexuses .card.grandwalker") ??
            document.querySelector<HTMLElement>("#my-nexuses .card") ??
            document.querySelector<HTMLElement>("#opp-nexuses .card")
        const spEl = document.querySelector<HTMLElement>("#my-spirits .card") ?? document.querySelector<HTMLElement>("#opp-spirits .card")
        const gwId = gwEl?.dataset.instanceId
        const spId = spEl?.dataset.instanceId
        if (!gwId) return
        const gwCard = gwEl?.dataset.cardId ? findSampleCard([gwEl.dataset.cardId]) : findSampleCard(["BS44-X09", "BS44-085"])
        if (kind === "vfx-oracle") {
            playCoreFlow({
                reason: "oracle",
                fromInstanceIds: spId ? [spId] : "trash",
                toInstanceId: gwId,
                count: 1,
                isMine: true,
                mode: currentVfxMode() === "off" ? "on" : currentVfxMode(),
                grandwalkerCard: gwCard,
            })
        } else if (spId) {
            playCoreFlow({
                reason: "kaihou",
                fromInstanceIds: [gwId],
                toInstanceId: spId,
                count: 2,
                isMine: true,
                mode: currentVfxMode() === "off" ? "on" : currentVfxMode(),
                grandwalkerCard: gwCard,
            })
        }
        return
    }
    if (kind === "vfx-kourin") {
        const spEl = document.querySelector<HTMLElement>("#my-spirits .card") ?? document.querySelector<HTMLElement>("#opp-spirits .card")
        const spId = spEl?.dataset.instanceId
        if (!spId) return
        const card = findSampleCard(["BS44-X01", "BS40-X01", "BS09-X35"])
        playKourin({
            card,
            cardName: card?.name ?? "太陽神龍ライジング・アポロドラゴンX",
            ontoCardId: spEl?.dataset.cardId,
            instanceId: spId,
            from: "hand",
            isMine: true,
            mode: currentVfxMode() === "off" ? "on" : currentVfxMode(),
        })
        return
    }
    if (kind === "vfx-rebirth" || kind === "vfx-rokuten" || kind === "vfx-kongen" || kind === "vfx-rebirth-vanish") {
        const spEl = document.querySelector<HTMLElement>("#my-spirits .card") ?? document.querySelector<HTMLElement>("#opp-spirits .card")
        const nxEl = document.querySelector<HTMLElement>("#my-nexuses .card") ?? document.querySelector<HTMLElement>("#opp-nexuses .card")
        const targetEl = kind === "vfx-kongen" ? (nxEl ?? spEl) : (spEl ?? nxEl)
        const instId = targetEl?.dataset.instanceId
        if (!instId) return
        const demoMode = currentVfxMode() === "off" ? "on" : currentVfxMode()
        if (kind === "vfx-rebirth") {
            const fromCard = findSampleCard(["SD55-TX01", "BS52-007", "SD56-TX01"])
            const toCard = findSampleCard(["SD55-TX01_B", "BS52-007_B", "SD56-TX01_B"])
            playRebirth({
                kind: "rebirth",
                fromCardId: fromCard?.cardId ?? "SD55-TX01",
                toCardId: toCard?.cardId ?? "SD55-TX01_B",
                cardName: toCard?.name ?? "時空龍皇クロノバース・ドラグーン",
                instanceId: instId,
                vanished: false,
                isMine: true,
                mode: demoMode,
            })
            return
        }
        if (kind === "vfx-rokuten") {
            const fromCard = findSampleCard(["SD57-TX01"])
            const toCard = findSampleCard(["SD57-TX01_B"])
            playRebirth({
                kind: "rokuten",
                fromCardId: fromCard?.cardId ?? "SD57-TX01",
                toCardId: toCard?.cardId ?? "SD57-TX01_B",
                cardName: toCard?.name ?? "天魔王ゴッド・ゼクス -天ノ型-",
                instanceId: instId,
                vanished: false,
                isMine: true,
                mode: demoMode,
            })
            return
        }
        if (kind === "vfx-kongen") {
            const fromCard = findSampleCard(["SD57-006_B"])
            const toCard = findSampleCard(["SD57-006"])
            playRebirth({
                kind: "kongenKaiki",
                fromCardId: fromCard?.cardId ?? "SD57-006_B",
                toCardId: toCard?.cardId ?? "SD57-006",
                cardName: toCard?.name ?? "オワリノ世界",
                instanceId: instId,
                vanished: false,
                isMine: true,
                mode: demoMode,
            })
            return
        }
        // vfx-rebirth-vanish: 転醒の半回転→色褪せのあと通常の消滅へつなぐ
        const fromCard = findSampleCard(["SD55-TX01", "BS52-007"])
        const toCard = findSampleCard(["SD55-TX01_B", "BS52-007_B"])
        const pos = targetEl ? centerInBoard(targetEl) : null
        const origin = pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.6 }
        const toName = toCard?.name ?? "時空龍皇クロノバース・ドラグーン"
        playVfxQueue([
            {
                badge: tr`転醒`,
                label: toName,
                tone: "crimson",
                holdMs: REBIRTH_VANISH_MS,
                noStretch: true,
                run: () => playRebirth({
                    kind: "rebirth",
                    fromCardId: fromCard?.cardId ?? "SD55-TX01",
                    toCardId: toCard?.cardId ?? "SD55-TX01_B",
                    cardName: toName,
                    instanceId: instId,
                    vanished: true,
                    isMine: true,
                    mode: demoMode,
                    originPos: origin,
                }),
            },
            {
                badge: tr`消滅`,
                label: toName,
                tone: "blue",
                holdMs: 860,
                derived: true,
                run: () => playDestroyVfx(origin, toName, true),
            },
        ])
        return
    }

    // --- 召喚カットイン（各色・名スピリット別） ---
    const summonMap: Record<string, { ids: string[]; fallbackColor: Color; fallbackName: string }> = {
        summon: { ids: ["BS09-X35", "BS01-X01"], fallbackColor: "red", fallbackName: "超神星龍ジークヴルム・ノヴァ" },
        "summon-nova": { ids: ["BS09-X35"], fallbackColor: "red", fallbackName: "超神星龍ジークヴルム・ノヴァ" },
        "summon-darknova": { ids: ["BS11-X02", "BS06-X22"], fallbackColor: "purple", fallbackName: "滅神星龍ダークヴルム・ノヴァ" },
        "summon-hououga": { ids: ["BS06-X23", "BS01-X03"], fallbackColor: "green", fallbackName: "天帝ホウオウガ" },
        "summon-ragna": { ids: ["BS09-X37", "BS10-X04"], fallbackColor: "white", fallbackName: "終焉の騎神ラグナ・ロック" },
        "summon-mika": { ids: ["BS02-X08", "BS05-X17"], fallbackColor: "yellow", fallbackName: "大天使ミカファール" },
        "summon-castle": { ids: ["BS04-X16", "BS03-X12"], fallbackColor: "blue", fallbackName: "機動要塞キャッスル・ゴレム" },
        "summon-yamato": { ids: ["BS14-X01", "BS16-X01"], fallbackColor: "red", fallbackName: "龍の覇王ジーク・ヤマト・フリード" },
        "summon-kenjin-brave": { ids: ["BS23-X07"], fallbackColor: "red", fallbackName: "真・裁きの神剣トゥルース・エデン" },
    }
    if (kind in summonMap) {
        const entry = summonMap[kind]!
        const card = findSampleCard(entry.ids)
        if (card) {
            const spec = resolveAceSpec(card, new Set()) ?? { callSign: "Xレア降臨", subtitle: "切り札召喚", accent: "gold" as const }
            const maxBp = card.levels.length > 0 ? Math.max(...card.levels.map((l) => l.bp)) : null
            showAceSummonCutin(card, card.colors[0] ?? entry.fallbackColor, card.colors[1] ?? card.colors[0] ?? entry.fallbackColor, maxBp, spec, "演出テスト", true)
        }
        return
    }

    if (kind === "summon-normal") {
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        if (myCard?.dataset.instanceId) {
            playLandingPulse(myCard.dataset.instanceId, "red", false)
            return
        }
        const zone = document.getElementById("my-spirits")
        const pos = zone ? centerInBoard(zone) : null
        if (pos) {
            const ring = document.createElement("div")
            ring.className = "pc-vfx-ring"
            ring.style.left = `${pos.x}px`
            ring.style.top = `${pos.y}px`
            ring.style.setProperty("--vfx-color", COLOR_HEX.red)
            layers.overlay.appendChild(ring)
            window.setTimeout(() => ring.remove(), 520)
        }
        return
    }

    // --- マジック・バースト ---
    if (kind === "magic" || kind === "magic-flash") {
        const card = findSampleCard(["BS14-099", "SD01-039", "BS01-144"])
        playMagicCastVfx(card, card?.name ?? "絶甲氷盾", "flash", true, "on")
        return
    }
    if (kind === "magic-main") {
        const card = findSampleCard(["SD01-033", "BS01-118", "SD01-034"])
        playMagicCastVfx(card, card?.name ?? "ヴィクトリーファイア", "main", true, "on")
        return
    }
    if (kind === "burst" || kind === "burst-mine" || kind === "burst-red") {
        const card = findSampleCard(["BS14-X01", "BS16-X01", "SD06-X01", "BS14-091"])
        playBurstActivationVfx(card, card?.name ?? "龍の覇王ジーク・ヤマト・フリード", true, "on", "red")
        return
    }
    if (kind === "burst-purple") {
        const card = findSampleCard(["BS14-X02", "BS14-096", "BS14-095", "BS14-020"])
        playBurstActivationVfx(card, card?.name ?? "呪の覇王カオティック・セイメイ", true, "on", "purple")
        return
    }
    if (kind === "burst-green") {
        const card = findSampleCard(["BS14-X03", "BS14-099", "BS14-030"])
        playBurstActivationVfx(card, card?.name ?? "風の覇王ドルクス・ウシワカ", true, "on", "green")
        return
    }
    if (kind === "burst-white") {
        const card = findSampleCard(["BS14-X04", "SD06-016", "BS14-103", "BS14-105"])
        playBurstActivationVfx(card, card?.name ?? "氷の覇王ミブロック・バラガン", true, "on", "white")
        return
    }
    if (kind === "burst-yellow") {
        const card = findSampleCard(["BS15-X05", "BS14-055", "BS14-107"])
        playBurstActivationVfx(card, card?.name ?? "光の覇王ルナアーク・カグヤ", true, "on", "yellow")
        return
    }
    if (kind === "burst-blue") {
        const card = findSampleCard(["BS15-X06", "BS14-061", "BS14-112"])
        playBurstActivationVfx(card, card?.name ?? "鉄の覇王サイゴード・ゴレム", true, "on", "blue")
        return
    }
    if (kind === "burst-opp") {
        const card = findSampleCard(["BS14-X04", "BS14-103", "BS14-X01"])
        playBurstActivationVfx(card, card?.name ?? "氷の覇王ミブロック・バラガン", false, "on")
        return
    }
    if (kind === "burst-magic") {
        const card = findSampleCard(["SD06-016", "BS14-103", "BS14-099"])
        playMagicCastVfx(card, card?.name ?? "絶甲氷盾", "flash", true, "on", true)
        return
    }

    // --- アルティメットトリガー（ヒット / ヒットしない / ガード / Wトリガー） ---
    if (kind === "ut-hit") {
        const revealed = findSampleCard(["SD19-001", "BS01-001", "SD01-001"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [{ cardId: revealed?.cardId ?? "BS01-001", cost: revealed?.cost ?? 3, hit: "hit" }],
            true,
            "on",
            false,
        )
        return
    }
    if (kind === "ut-miss") {
        const revealed = findSampleCard(["BS09-X35", "BS01-X01", "SD19-X01"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [{ cardId: revealed?.cardId ?? "BS09-X35", cost: revealed?.cost ?? 8, hit: "miss" }],
            true,
            "on",
            false,
        )
        return
    }
    if (kind === "ut-guard") {
        const revealed = findSampleCard(["SD19-001", "BS01-001", "SD01-001"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [{ cardId: revealed?.cardId ?? "BS01-001", cost: revealed?.cost ?? 3, hit: "guard" }],
            true,
            "on",
            true,
        )
        return
    }
    if (kind === "ut-double") {
        const c1 = findSampleCard(["SD19-001", "BS01-001"])
        const c2 = findSampleCard(["BS09-X35", "BS01-X01"])
        playUltimateTriggerVfx(
            "アルティメット・ジークフリード",
            6,
            [
                { cardId: c1?.cardId ?? "BS01-001", cost: c1?.cost ?? 3, hit: "hit" },
                { cardId: c2?.cardId ?? "BS09-X35", cost: c2?.cost ?? 8, hit: "miss" },
            ],
            true,
            "on",
            false,
        )
        return
    }

    // --- キーワード個別再生（kw:<keyword>） ---
    if (kind === "keyword") {
        playKeywordVfx("clash", "龍星皇メテオヴルム", true, "on", undefined, "【激突】")
        return
    }
    if (kind.startsWith("kw:")) {
        const kw = kind.slice(3) as Keyword
        const spec = KEYWORD_VFX_MAP[kw]
        if (spec) {
            const sampleNames: Partial<Record<Keyword, string>> = {
                clash: "龍星皇メテオヴルム",
                soku: "天帝ホウオウガ",
                bofu: "剣王獣ビャク・ガロウ",
                jugeki: "魔界七将デスペラード",
                funsai: "機動要塞キャッスル・ゴレム",
                daifunsai: "機動要塞キャッスル・ゴレム",
                awaken: "龍皇ジークフリード",
                superAwaken: "超神星龍ジークヴルム・ノヴァ",
                seimei: "幻獣王リーン",
                kyoshu: "巨人大帝アレクサンダー",
                hyoheki: "鎧神機ヴァルハランス",
                kobo: "大天使イスフィール",
                tensho: "魔龍帝ジークフリード",
                fushi: "魔界七将ベルゼビート",
                rensa: "輝龍シャイニング・ドラゴン",
                kyoka: "龍の覇王ジーク・ヤマト・フリード",
                batto: "光輝龍皇シャイニング・ドラゴン・アーク",
                bunshin: "烈の覇王セイリュービ",
            }
            const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
            playKeywordVfx(kw, sampleNames[kw] ?? spec.label, true, "on", myCard?.dataset.instanceId)
        }
        return
    }

    // --- 破壊・消滅・バウンス・デッキ戻し・デッキ破棄 ---
    const oppTargetPos = (): { x: number; y: number } => {
        const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
        const pos = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
        return pos ? { x: pos.x, y: pos.y } : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 }
    }
    if (kind === "removal") {
        const pos = oppTargetPos()
        playDestroyVfx({ x: pos.x - 190, y: pos.y }, "サンプル破壊スピリット", false)
        playDestroyVfx({ x: pos.x, y: pos.y }, "サンプル消滅スピリット", true)
        playBounceToHandVfx({ x: pos.x + 190, y: pos.y }, "サンプルバウンススピリット", false)
        return
    }
    if (kind === "removal-destroy") {
        playDestroyVfx(oppTargetPos(), "龍皇ジークフリード", false)
        return
    }
    if (kind === "removal-vanish") {
        playDestroyVfx(oppTargetPos(), "ボーン・ドッグ", true)
        return
    }
    if (kind === "removal-bounce") {
        playBounceToHandVfx(oppTargetPos(), "要塞皇オーディーン", false)
        return
    }
    if (kind === "removal-deck-top") {
        playReturnToDeckVfx(oppTargetPos(), "天帝ホウオウガ", false, "top")
        return
    }
    if (kind === "removal-deck-bottom") {
        playReturnToDeckVfx(oppTargetPos(), "巨神機トール", false, "bottom")
        return
    }
    if (kind === "removal-mill") {
        playDeckMillVfx(false, 5)
        return
    }

    // --- バトル・ライフ・効果タグ・フェーズ帯 ---
    if (kind === "block-clash") {
        const oppCard = document.querySelector<HTMLElement>("#opp-spirits .card")
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        const pA = myCard ? centerInBoard(myCard) : centerInBoard(document.getElementById("my-spirits")!)
        const pB = oppCard ? centerInBoard(oppCard) : centerInBoard(document.getElementById("opp-spirits")!)
        if (oppCard) {
            oppCard.classList.remove("vfx-block-guard")
            void oppCard.offsetWidth
            oppCard.classList.add("vfx-block-guard")
            window.setTimeout(() => oppCard.classList.remove("vfx-block-guard"), 480)
        }
        if (pB) {
            const cx = pA ? (pA.x + pB.x) / 2 : pB.x
            const cy = pA ? (pA.y + pB.y) / 2 : pB.y
            const spark = document.createElement("div")
            spark.className = "pc-vfx-clash-spark"
            spark.style.left = `${cx}px`
            spark.style.top = `${cy}px`
            layers.overlay.appendChild(spark)
            window.setTimeout(() => spark.remove(), 550)
        }
        layers.overlay.querySelector(".pc-vfx-clash-plate")?.remove()
        const plate = document.createElement("div")
        plate.className = "pc-vfx-clash-plate"
        plate.innerHTML =
            `<div class="pc-vfx-clash-side win"><span class="pc-vfx-clash-role">アタック</span><strong class="pc-vfx-clash-bp">15,000</strong><span class="pc-vfx-clash-name">超神星龍ジークヴルム・ノヴァ</span></div>` +
            `<div class="pc-vfx-clash-vs">VS</div>` +
            `<div class="pc-vfx-clash-side"><span class="pc-vfx-clash-role">ブロック</span><strong class="pc-vfx-clash-bp">10,000</strong><span class="pc-vfx-clash-name">要塞皇オーディーン</span></div>`
        layers.overlay.appendChild(plate)
        window.setTimeout(() => plate.remove(), 1150)
        return
    }

    if (kind === "life-opp" || kind === "life-self") {
        const isMine = kind === "life-self"
        const pod = document.getElementById(isMine ? "mat-life-self" : "mat-life-opp")
        if (pod) {
            pod.classList.remove("vfx-life-hit")
            void pod.offsetWidth
            pod.classList.add("vfx-life-hit")
            window.setTimeout(() => pod.classList.remove("vfx-life-hit"), 560)
            const pos = centerInBoard(pod)
            if (pos) {
                const ring = document.createElement("div")
                ring.className = "pc-vfx-ring life-dmg"
                ring.style.left = `${pos.x}px`
                ring.style.top = `${pos.y}px`
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 680)
                const pop = document.createElement("div")
                pop.className = "pc-vfx-life-pop"
                pop.style.left = `${pos.x}px`
                pop.style.top = `${pos.y}px`
                pop.textContent = "-1"
                layers.overlay.appendChild(pop)
                window.setTimeout(() => pop.remove(), 980)
            }
        }
        if (isMine) {
            const game = document.getElementById("game")
            if (game) {
                game.classList.remove("vfx-board-hit")
                void game.offsetWidth
                game.classList.add("vfx-board-hit")
                window.setTimeout(() => game.classList.remove("vfx-board-hit"), 420)
            }
        }
        return
    }

    if (kind === "effect-trigger") {
        const myCard = document.querySelector<HTMLElement>("#my-spirits .card")
        const pos = myCard ? centerInBoard(myCard) : centerInBoard(document.getElementById("my-spirits")!)
        if (myCard) {
            myCard.classList.remove("vfx-effect-pulse")
            void myCard.offsetWidth
            myCard.classList.add("vfx-effect-pulse")
            myCard.style.setProperty("--vfx-color", COLOR_HEX.red)
            window.setTimeout(() => myCard.classList.remove("vfx-effect-pulse"), 720)
        }
        if (pos) {
            const tag = document.createElement("div")
            tag.className = "pc-vfx-effect-tag"
            tag.style.left = `${pos.x}px`
            tag.style.top = `${Math.max(24, pos.y - 40)}px`
            tag.style.setProperty("--vfx-color", COLOR_HEX.red)
            tag.textContent = "アタック時効果"
            layers.overlay.appendChild(tag)
            window.setTimeout(() => tag.remove(), 1100)
        }
        return
    }

    if (kind === "phase-turn") {
        showPhaseRibbon("あなたのターン", "ターン 4", "mine")
        return
    }
    if (kind === "phase-attack") {
        showPhaseRibbon("アタックステップ", "攻撃フェイズ", "attack")
        return
    }

    // --- アタック宣言（通常 / エース） ---
    const isAceAtk = kind !== "attack-normal"
    const myCard = document.querySelector<HTMLElement>("#my-spirits .card") ?? document.getElementById("my-spirits")
    const oppLife = document.getElementById("mat-life-opp") ?? document.getElementById("opponent-area")
    const from = myCard ? centerInBoard(myCard) : null
    const to = oppLife ? centerInBoard(oppLife) : null
    if (myCard?.classList.contains("card")) {
        myCard.classList.remove("vfx-lunge-up")
        void myCard.offsetWidth
        myCard.classList.add("vfx-lunge-up")
        window.setTimeout(() => myCard.classList.remove("vfx-lunge-up"), 460)
    }
    if (from && to) {
        drawAttackVector(layers.svg, from.x, from.y, to.x, to.y, isAceAtk ? COLOR_HEX.red : COLOR_HEX.blue, isAceAtk)
    }

    layers.overlay.querySelector(".pc-vfx-attack-ribbon")?.remove()
    if (activeAttackRibbonTimer.current !== null) {
        window.clearTimeout(activeAttackRibbonTimer.current)
        activeAttackRibbonTimer.current = null
    }
    const ribbon = document.createElement("div")
    ribbon.className = `pc-vfx-attack-ribbon mine${isAceAtk ? " ace" : ""}`
    ribbon.style.setProperty("--vfx-c1", isAceAtk ? COLOR_HEX.red : COLOR_HEX.blue)
    const sym = document.createElement("img")
    sym.src = isAceAtk ? SYMBOL_IMG.red : SYMBOL_IMG.blue
    sym.alt = ""
    sym.className = "pc-vfx-ribbon-sym"
    const tag = document.createElement("span")
    tag.className = "pc-vfx-attack-tag"
    tag.textContent = isAceAtk ? "エースアタック" : "アタック宣言"
    const name = document.createElement("span")
    name.className = "pc-vfx-attack-name"
    name.textContent = isAceAtk ? "超神星龍ジークヴルム・ノヴァ" : "ライト・ブレイドラ"
    const stats = document.createElement("span")
    stats.className = "pc-vfx-attack-bp"
    stats.textContent = isAceAtk ? "BP 15,000  /  シンボル 2" : "BP 3,000"
    ribbon.append(sym, tag, name, stats)
    layers.overlay.appendChild(ribbon)
    activeAttackRibbonTimer.current = window.setTimeout(() => {
        ribbon.remove()
        activeAttackRibbonTimer.current = null
    }, 1200)
}

// ---------------------------------------------------------------------------

// renderer.ts の render() 末尾（フィールドDOM描画完了後）から毎回呼ぶ
export function syncBattleVfx(view: GameView, newEvents: GameEvent[], choiceActive = false): void {
    const allInsts = collectFieldInstances(view)
    const currentFieldIds = new Set(allInsts.map((x) => x.inst.instanceId))
    const currentRestedIds = new Set(allInsts.filter((x) => x.inst.isRested).map((x) => x.inst.instanceId))
    const currentCardStates = captureCardStates(view, allInsts)
    const currChoiceSnap = pendingChoiceSnapshot(view.pendingChoice)
    const currentBattleKey = view.battle ? `${view.turn}:${view.battle.attackerInstanceId}` : null
    const currentBlockerId = view.battle?.blockerInstanceId ?? null
    const hasEffectNotice = document.getElementById("effect-notice") !== null || newEvents.some((e) => e.type === "effect")
    const isIdle = !choiceActive && !hasEffectNotice

    const isNewMatch =
        !snap.current.initialized ||
        (view.turn === 1 && snap.current.turn > 1) ||
        view.log.length < snap.current.logLen

    if (isNewMatch) {
        pruneOwnCoreSpends()
        const rects = captureCardRects(allInsts)
        snap.current = {
            initialized: true,
            turn: view.turn,
            phase: view.phase,
            logLen: view.log.length,
            fieldIds: currentFieldIds,
            restedIds: currentRestedIds,
            cardStates: currentCardStates,
            pendingChoiceKey: currChoiceSnap.key,
            pendingChoiceIsEffect: currChoiceSnap.isEffect,
            battleKey: currentBattleKey,
            blockerId: currentBlockerId,
            cardRects: rects,
            burstSet: { p1: view.players.p1.burstSet, p2: view.players.p2.burstSet },
            burstCardId: { p1: view.players.p1.burst, p2: view.players.p2.burst },
            burstRevealed: { p1: view.players.p1.burstRevealed, p2: view.players.p2.burstRevealed },
            trashLen: { p1: view.players.p1.trashCards.length, p2: view.players.p2.trashCards.length },
            soulCore: { p1: view.players.p1.soulCore, p2: view.players.p2.soulCore },
        }
        if (isPcVfxEnabled() && currentVfxMode() === "on" && view.turn === 1 && !view.winner) {
            const mine = view.turnPlayer === view.you
            showPhaseRibbon(tr`${sideWord(mine, tr`あなた`)}のターン`, tr`ターン ${view.turn}`, mine ? "mine" : "opp", isIdle)
        }
        return
    }

    const enabled = isPcVfxEnabled()
    const mode = currentVfxMode()

    // 決着のフレームも演出する（最後のライフ減少を見せてから勝敗の画面へ。2026-12-04 ユーザー指摘）
    if (enabled) {
        let majorCutinShown = false
        let keywordShownThisFrame = false
        const queue: VfxQueueStep[] = []
        // 破壊された個体の直前座標を同フレーム内の「破壊時効果」でも使えるよう記憶しておく
        const destroyedOrigins = new Map<string, { x: number; y: number }>()
        const markDerived = (): boolean => queue.length > 0

        // effect イベントの logAt から直後のログ1行目を要約として拾う
        // 効果の結果の行（この効果の位置から、次の出来事の位置の手前まで。4行まで）。効果の札に全部出し、別の通知は出さない
        const effectLogAts = newEvents.filter((e) => "logAt" in e).map((e) => (e as { logAt: number }).logAt)
        const extractEffectLines = (logAt: number): string | undefined => {
            const first = view.logTotal - view.log.length
            const end = Math.min(...effectLogAts.filter((n) => n > logAt), view.logTotal)
            const lines = view.log.slice(Math.max(0, logAt - first), Math.max(0, end - first)).map((l) => l.trim()).filter((l) => l !== "")
            return lines.length === 0 ? undefined : lines.slice(0, 4).join("\n")
        }
        const extractLogDetail = (logAt: number): string | undefined => {
            const first = view.logTotal - view.log.length
            const idx = Math.max(0, logAt - first)
            const line = view.log[idx]
            if (!line) return undefined
            const trimmed = line.trim()
            return trimmed.length > 34 ? `${trimmed.slice(0, 33)}…` : trimmed
        }

        // 1. 新規召喚・配置の検出（エースはカットイン、通常召喚・配置も着地演出としてキューに載せる）
        //    合体していたブレイヴをスピリット状態で場に残しただけ（braveRemained）のときは召喚ではないので除外する（#1500）
        const braveRemainedIds = new Set(newEvents.filter((e) => e.type === "braveRemained").map((e) => e.instanceId))
        const kongenKaikiIds = new Set(newEvents.filter((e) => e.type === "kongenKaiki").map((e) => e.toInstanceId))
        const newlyEntered = allInsts.filter((item) => !snap.current.fieldIds.has(item.inst.instanceId))
        if (newlyEntered.length > 0) {
            const manualCovers = getAllDeckCoverIds()
            let aceCandidate: { item: (typeof newlyEntered)[number]; card: CardData; spec: SignatureSpec } | null = null
            const normalEntered: Array<{ item: (typeof newlyEntered)[number]; card: CardData; color: Color }> = []
            for (const item of newlyEntered) {
                if (braveRemainedIds.has(item.inst.instanceId) || kongenKaikiIds.has(item.inst.instanceId)) continue
                const card = master(item.inst.cardId)
                const spec = resolveAceSpec(card, manualCovers)
                const color = primaryColorOf(item.inst, card)
                if (spec !== null && (!aceCandidate || card.cost >= aceCandidate.card.cost)) {
                    aceCandidate = { item, card, spec }
                } else {
                    normalEntered.push({ item, card, color })
                }
            }
            if (aceCandidate && mode === "on") {
                const c = aceCandidate.card
                const bp = c.type === "spirit" || c.type === "ultimate" ? effectiveBp(view, aceCandidate.item.pid, aceCandidate.item.inst) : null
                const isMine = aceCandidate.item.pid === view.you
                const c1 = primaryColorOf(aceCandidate.item.inst, c)
                const c2 = secondaryColorOf(aceCandidate.item.inst, c)
                const spec = aceCandidate.spec
                const instId = aceCandidate.item.inst.instanceId
                playLandingPulse(instId, c1, true)
                queue.push({
                    badge: tr`召喚`,
                    label: displayCardName(c),
                    tone: "gold",
                    holdMs: 1350,
                    run: () => {
                        showAceSummonCutin(c, c1, c2, bp, spec, tr`${sideWord(isMine, tr`あなた`)}の召喚`, isMine)
                    },
                })
                majorCutinShown = true
            } else if (aceCandidate) {
                playLandingPulse(aceCandidate.item.inst.instanceId, primaryColorOf(aceCandidate.item.inst, aceCandidate.card), false)
            }
            // 通常召喚・効果による召喚／配置の着地演出はキューの空きを待たず場に出た瞬間に鳴らす（キュー満杯で落ちたり遅れたりしない。#1029）
            for (const entry of normalEntered) {
                playLandingPulse(entry.item.inst.instanceId, entry.color, false)
            }
        }

        // 2. アタック宣言の検出
        // 前のアタッカーが場を離れてアタッカーが替わったのは、分離したブレイヴの引き継ぎ（サーバーの takeOverBattle。Q4774）で宣言ではない。
        // 矢印は出さない（2026-12-04 ユーザー指摘）。前の画面がバトル中かだけで見ると、同じ更新に入った次のアタックの宣言まで消える
        const prevAttackerId = snap.current.battleKey?.split(":")[1]
        const takenOver = prevAttackerId !== undefined && snap.current.battleKey?.startsWith(`${view.turn}:`) === true && !currentFieldIds.has(prevAttackerId)
        if (currentBattleKey !== null && currentBattleKey !== snap.current.battleKey && !takenOver) {
            const { attackerPid } = battleSides(view)
            const atkInst = view.battle
                ? findCombatant(view.players[attackerPid], view.battle.attackerInstanceId)
                : undefined
            const atkName = atkInst ? displayCardName(master(atkInst.cardId)) : tr`アタック宣言`
            queue.push({
                badge: tr`アタック`,
                label: atkName,
                tone: "crimson",
                // 名前の帯（pc-vfx-attack-ribbon）は 1200ms 出ているので、消えてから次（アタック時効果など）へ進む。
                // 短いと帯とアタック時効果の表示が重なった（2026-12-02 ユーザー指摘）
                holdMs: 1250,
                run: () => playAttackDeclaration(view, mode),
            })
            majorCutinShown = true
        }

        // 3. ブロック宣言・BP激突の検出
        if (currentBlockerId !== null && currentBlockerId !== snap.current.blockerId) {
            queue.push({
                badge: tr`ブロック`,
                label: tr`BP激突`,
                tone: "gold",
                holdMs: 980,
                run: () => playBlockClash(view, mode),
            })
            majorCutinShown = true
        }

        // 3.5 ソウルドライブ等でソウルコアがゲームから除外されたとき、直前にあった盤面位置で割れる演出を出す（#1500）
        for (const pid of ["p1", "p2"] as const) {
            const prevSoul = snap.current.soulCore[pid]
            const currSoul = view.players[pid].soulCore
            if (prevSoul && prevSoul.zone !== "removed" && currSoul?.zone === "removed") {
                const isMine = pid === view.you
                const origin = resolveSoulCoreOrigin(prevSoul, isMine)
                if (origin) {
                    queue.push({
                        badge: tr`ソウルコア除外`,
                        label: tr`${sideWord(isMine, tr`自分`)}のソウルコア`,
                        tone: "gold",
                        holdMs: 1200,
                        noStretch: true,
                        derived: markDerived(),
                        run: () => playSoulCoreShatterVfx(origin),
                    })
                }
            }
        }

        // 4. ゲームイベント別演出を発生順にキュー積載（マジック→破壊→破壊時効果→ドロー等の派生連鎖を順番に可視化）
        let deferredHeld = false
        const hasNonDrawEvents = newEvents.some((e) => e.type !== "draw") || queue.length > 0
        // コアを置いただけの《神託》（召喚・煌臨からの coreFlow）は、演出「あり」では中央「効果発揮」・創界神上「効果発動」の札を出さない
        // （配置時のデッキ破棄 fromInstanceIds === "trash" や、「控えめ」「なし」設定では今までどおり出す）
        const suppressOracleEffectNoticeIds = new Set<string>()
        if (mode === "on") {
            for (const e of newEvents) {
                if (e.type === "coreFlow" && e.reason === "oracle" && Array.isArray(e.fromInstanceIds)) {
                    suppressOracleEffectNoticeIds.add(e.toInstanceId)
                }
                // 転醒・裏返し・根幻回帰で裏の面が回る前に一瞬見えないよう、描画直後に本物のカードを隠す
                if (e.type === "flip") {
                    hideRealCardForFlip(e.instanceId)
                    if (flipTravels(e.fromCardId, e.toCardId)) holdGap(e.instanceId, e.instanceId, e.pid === view.you, master(e.fromCardId).type === "nexus", snap.current.cardRects)
                    showFlipStill(e.instanceId, e.fromCardId, snap.current.cardRects.get(e.instanceId) ?? null)
                }
                else if (e.type === "kongenKaiki") {
                    hideRealCardForFlip(e.toInstanceId)
                    if (flipTravels(e.fromCardId, e.toCardId)) holdGap(e.toInstanceId, e.fromInstanceId, e.pid === view.you, master(e.fromCardId).type === "nexus", snap.current.cardRects)
                    showFlipStill(e.toInstanceId, e.fromCardId, snap.current.cardRects.get(e.fromInstanceId) ?? null)
                }
            }
        }
        for (let evIdx = 0; evIdx < newEvents.length; evIdx++) {
            const ev = newEvents[evIdx]!
            const isMine = ev.pid === view.you
            switch (ev.type) {
                case "magic": {
                    const card = ev.cardId ? master(ev.cardId) : null
                    const name = card ? displayCardName(card) : trMessage(ev.cardName)
                    const isCounter = ev.timing === "triggerCounter" || ev.timing === "zeroCounter" || ev.timing === "paidZeroCounter"
                    const rawDetail = extractLogDetail(ev.logAt)
                    const detail = rawDetail !== undefined ? trMessage(rawDetail) : undefined
                    queue.push({
                        badge: ev.timing === "zeroCounter" ? tr`ゼロカウンター` : ev.timing === "paidZeroCounter" ? tr`カウンター` : isCounter ? tr`Tカウンター` : ev.timing === "flash" ? tr`フラッシュ` : tr`マジック`,
                        label: name,
                        detail,
                        tone: isCounter ? "blue" : "gold",
                        // 結果が軽い（ドローなど）ならカットイン（1350ms）が終わったら進む
                        ...(isLightEffectDetail(rawDetail) ? { holdMs: 1350, noStretch: true } : { holdMs: 1200 }),
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playMagicCastVfx(card, name, ev.timing, isMine, mode, false),
                    })
                    majorCutinShown = true
                    break
                }
                case "burst": {
                    const card = ev.cardId ? master(ev.cardId) : null
                    const name = card ? displayCardName(card) : trMessage(ev.cardName)
                    queue.push({
                        badge: tr`バースト`,
                        label: name,
                        tone: "crimson",
                        holdMs: 2050,
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playBurstActivationVfx(card, name, isMine, mode),
                    })
                    majorCutinShown = true
                    break
                }
                case "burstMagicEffect": {
                    const card = master(ev.cardId)
                    const name = displayCardName(card)
                    const rawDetail = extractLogDetail(ev.logAt)
                    const detail = rawDetail !== undefined ? trMessage(rawDetail) : undefined
                    queue.push({
                        badge: tr`バースト効果`,
                        label: name,
                        detail,
                        tone: "gold",
                        // 結果が軽い（ドローなど）ならカットイン（1350ms）が終わったら進む
                        ...(isLightEffectDetail(rawDetail) ? { holdMs: 1350, noStretch: true } : { holdMs: 1200 }),
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playMagicCastVfx(card, name, ev.timing, isMine, mode, true),
                    })
                    majorCutinShown = true
                    break
                }
                case "uTrigger": {
                    const hitCount = ev.placed.filter((p) => p.hit === "hit").length
                    const verdictTag = ev.guarded ? tr`ガード` : hitCount > 0 ? tr`ヒット` : tr`ガード`
                    const uName = trMessage(ev.ultimateName)
                    queue.push({
                        badge: tr`Uトリガー`,
                        label: tr`${uName}（${verdictTag}）`,
                        tone: ev.guarded ? "blue" : hitCount > 0 ? "gold" : "neutral",
                        holdMs: 2560,
                        derived: markDerived(),
                        deferChoice: true,
                        run: () => playUltimateTriggerVfx(uName, ev.ultimateCost, ev.placed, isMine, mode, ev.guarded === true),
                    })
                    majorCutinShown = true
                    break
                }
                case "destroy": {
                    // 連続する同種の消滅／破壊は1段にまとめ、それぞれの元の位置で同時に演出する（#1006）
                    const vanish = ev.vanish === true
                    const batch: Array<{ ev: Extract<GameEvent, { type: "destroy" }>; origin: { x: number; y: number } }> = []
                    let j = evIdx
                    while (j < newEvents.length) {
                        const cur = newEvents[j]!
                        if (cur.type !== "destroy" || (cur.vanish === true) !== vanish) break
                        const curOrigin = resolveLeaveOrigin(cur.instanceId, cur.pid, cur.pid === view.you)
                        if (curOrigin) {
                            if (cur.instanceId) destroyedOrigins.set(cur.instanceId, curOrigin)
                            batch.push({ ev: cur, origin: curOrigin })
                        }
                        j++
                    }
                    evIdx = j - 1
                    if (batch.length > 0) {
                        const firstEv = batch[0]!.ev
                        const firstName = trMessage(firstEv.cardName)
                        const label = batch.length === 1 ? firstName : tr`${firstName} ほか${batch.length - 1}体`
                        queue.push({
                            badge: vanish ? tr`消滅` : tr`破壊`,
                            label,
                            tone: vanish ? "blue" : "crimson",
                            holdMs: 860,
                            derived: markDerived(),
                            run: () => {
                                for (const item of batch) {
                                    onLeaveVfx(item.ev.instanceId)
                                    playDestroyVfx(item.origin, trMessage(item.ev.cardName), vanish)
                                }
                            },
                        })
                    }
                    break
                }
                case "returnToHand": {
                    const origin = resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
                    if (origin) {
                        const name = trMessage(ev.cardName)
                        queue.push({
                            badge: tr`手札戻し`,
                            label: name,
                            tone: "blue",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => { onLeaveVfx(ev.instanceId); playBounceToHandVfx(origin, name, isMine) },
                        })
                    }
                    break
                }
                case "returnToDeck": {
                    const origin = resolveLeaveOrigin(ev.instanceId, ev.pid, isMine)
                    if (origin) {
                        const name = trMessage(ev.cardName)
                        queue.push({
                            badge: ev.position === "top" ? tr`デッキ上` : tr`デッキ下`,
                            label: name,
                            tone: "gold",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => { onLeaveVfx(ev.instanceId); playReturnToDeckVfx(origin, name, isMine, ev.position) },
                        })
                    }
                    break
                }
                case "exhaust": {
                    // 場に残っているカードの疲労は下の 5.5 が出す。同じ更新のうちに場を離れたカードは、離れる演出の前に疲労を見せる
                    // （疲労させてから手札に戻す効果で、最後に選んだ1体だけ疲労を飛ばして戻っていた。2026-12-27 ユーザー指摘）
                    const batch: Array<Extract<GameEvent, { type: "exhaust" }>> = []
                    let j = evIdx
                    for (; j < newEvents.length && newEvents[j]!.type === "exhaust"; j++) {
                        const cur = newEvents[j] as Extract<GameEvent, { type: "exhaust" }>
                        const leaves = newEvents.slice(j + 1).some((e) => (e.type === "destroy" || e.type === "returnToHand" || e.type === "returnToDeck") && e.instanceId === cur.instanceId)
                        if (leaves && !currentFieldIds.has(cur.instanceId)) batch.push(cur)
                    }
                    evIdx = j - 1
                    if (batch.length === 0) break
                    const name = trMessage(batch[0]!.cardName)
                    queue.push({
                        badge: tr`疲労`,
                        label: batch.length === 1 ? name : tr`${name} ほか${batch.length - 1}体`,
                        tone: "neutral",
                        holdMs: 700,
                        noStretch: true,
                        derived: markDerived(),
                        run: () => {
                            for (const e of batch) {
                                playCardStateChangeVfx(e.instanceId, { rested: true })
                                restHeldLeave(e.instanceId)
                            }
                        },
                    })
                    break
                }
                case "braveRemained": {
                    const name = trMessage(ev.cardName)
                    queue.push({
                        badge: tr`残留`,
                        label: tr`${name}を残した`,
                        tone: "gold",
                        holdMs: 850,
                        noStretch: true,
                        derived: markDerived(),
                        run: () => {
                            showPhaseRibbon(
                                tr`${name}を残した`,
                                isSpectating() ? tr`${sideWord(isMine, "")}のブレイヴ残留` : isMine ? tr`ブレイヴ残留` : tr`相手のブレイヴ残留`,
                                isMine ? "mine" : "opp",
                                false,
                            )
                        },
                    })
                    break
                }
                case "mill": {
                    if (ev.cardIds.length > 0) {
                        const cnt = ev.cardIds.length
                        queue.push({
                            badge: tr`デッキ破棄`,
                            label: tr`${sideWord(isMine, tr`自分`)} ${cnt}枚`,
                            tone: "blue",
                            holdMs: 760,
                            derived: markDerived(),
                            run: () => playDeckMillVfx(isMine, cnt),
                        })
                    }
                    break
                }
                case "lifeDamage": {
                    if (ev.amount > 0) {
                        const amt = ev.amount
                        queue.push({
                            badge: tr`ライフ`,
                            label: `${sideWord(isMine, tr`自分`)} -${amt}`,
                            tone: "crimson",
                            holdMs: 800,
                            derived: markDerived(),
                            run: () => {
                                releaseDeferredStat(ev.pid, "life", amt)
                                playLifeDamageVfx(view, ev.pid, amt)
                            },
                        })
                    }
                    break
                }
                case "draw": {
                    if (ev.count > 0) {
                        // ドローステップの通常1枚ドロー単発は静かに流し、効果や複数枚ドロー・派生チェーンではキューに載せる
                        const isPlainTurnDraw = !hasNonDrawEvents && ev.count === 1 && view.phase === "draw"
                        if (!isPlainTurnDraw) {
                            const cnt = ev.count
                            holdDeferredStat(ev.pid, "deck", cnt)
                            holdDeferredStat(ev.pid, "hand", cnt)
                            deferredHeld = true
                            queue.push({
                                badge: tr`ドロー`,
                                label: tr`${sideWord(isMine, tr`自分`)} +${cnt}枚`,
                                tone: "blue",
                                holdMs: 720,
                                derived: markDerived(),
                                run: () => {
                                    releaseDeferredStat(ev.pid, "deck", cnt)
                                    releaseDeferredStat(ev.pid, "hand", cnt)
                                    playDrawVfx(isMine, cnt)
                                },
                            })
                        }
                    }
                    break
                }
                case "reveal": {
                    if (ev.cardIds.length > 0) {
                        const ids = [...ev.cardIds]
                        queue.push({
                            badge: tr`オープン`,
                            label: tr`${sideWord(isMine, tr`自分`)} ${ids.length}枚公開`,
                            tone: "gold",
                            holdMs: 1180,
                            derived: markDerived(),
                            run: () => playRevealCardsVfx(ids, isMine),
                        })
                    }
                    break
                }
                case "effect": {
                    if (
                        ev.heading === undefined &&
                        ev.trigger === undefined &&
                        ev.instanceId !== undefined &&
                        suppressOracleEffectNoticeIds.has(ev.instanceId)
                    ) {
                        break
                    }
                    const heading = ev.heading ?? ""
                    const meta = classifyEffectEvent(heading, ev.trigger)
                    // 【強襲】はコスト（ネクサス疲労）を払って解決した瞬間に下の専用検出でネクサス→スピリットのエネルギー移送を出すため、
                    // 発動確認／コスト選択の段階では演出を出さない
                    if (meta.kw === "kyoshu") {
                        break
                    }
                    if (meta.kw) keywordShownThisFrame = true
                    const rawDetail = extractEffectLines(ev.logAt)
                    const detail = rawDetail !== undefined ? rawDetail.split("\n").map(trMessage).join("\n") : undefined
                    const fallbackOrigin = ev.instanceId ? (destroyedOrigins.get(ev.instanceId) ?? null) : null
                    const isPlateEffect =
                        meta.isMajorTrigger === true ||
                        !ev.instanceId ||
                        !cardElementById(ev.instanceId)
                    const isLight = isLightEffectDetail(rawDetail)
                    queue.push({
                        badge: meta.badge,
                        label: displayCardName(master(ev.cardId)),
                        detail,
                        tone: meta.tone,
                        // 結果の行が多いほど読む時間を足す（1行ごとに0.5秒）
                        holdMs: isLight
                            ? 700
                            : (isPlateEffect || detail !== undefined ? 1100 : 880) + 500 * Math.max(0, (detail?.split("\n").length ?? 1) - 1),
                        noStretch: true,
                        derived: markDerived(),
                        run: () => { playCardEffectTrigger(view, ev, mode, detail, fallbackOrigin) },
                    })
                    break
                }
                case "coreFlow": {
                    // 《神託》・【界放】は操作やほかの演出を待たせず、その場で重ねて出す（VFX_GRANDWALKER_KOURIN.md §1）
                    playCoreFlowVfx(view, ev, mode)
                    break
                }
                case "kourin": {
                    const card = master(ev.cardId)
                    const name = displayCardName(card)
                    queue.push({
                        badge: tr`煌臨`,
                        label: name,
                        tone: "gold",
                        holdMs: mode === "minimal" ? 700 : KOURIN_TOTAL_MS,
                        noStretch: true,
                        derived: markDerived(),
                        run: () => playKourinVfx(view, ev, mode),
                    })
                    majorCutinShown = true
                    break
                }
                case "flip": {
                    const toCard = master(ev.toCardId)
                    const name = displayCardName(toCard)
                    const originPos = snap.current.cardRects.get(ev.instanceId) ?? null
                    const isVanished = ev.result === "vanished"
                    const isEffect = ev.cause.kind === "effect"
                    const isRokuten = ev.cause.kind === "rebirth" && ev.cause.name === "六天転醒"
                    if (mode === "minimal" && (isVanished || isEffect)) {
                        for (const up of newEvents) if (up.type === "countUp" && up.sourceInstanceId === ev.instanceId) playCountUpVfx(view, up, mode, originPos)
                        break
                    }
                    const holdMs = isVanished
                        ? REBIRTH_VANISH_MS
                        : isEffect
                          ? REBIRTH_EFFECT_MS
                          : mode === "minimal"
                            ? 900
                            : REBIRTH_TOTAL_MS + (flipTravels(ev.fromCardId, ev.toCardId) ? REBIRTH_TRAVEL_MS : 0)
                    queue.push({
                        badge: isEffect ? tr`裏返し` : isRokuten ? tr`六天転醒` : tr`転醒`,
                        label: name,
                        tone: isRokuten ? "blue" : "crimson",
                        holdMs,
                        noStretch: true,
                        derived: markDerived(),
                        run: () => {
                            playFlipVfx(view, ev, mode, originPos)
                            // この裏返りで増えたカウントは、裏が開いてから飛ばす
                            for (const up of newEvents) {
                                if (up.type === "countUp" && up.sourceInstanceId === ev.instanceId) playCountUpVfx(view, up, mode, originPos, mode === "on" ? COUNT_UP_AFTER_FLIP_MS + (flipTravels(ev.fromCardId, ev.toCardId) ? REBIRTH_TRAVEL_MS + 250 : 0) : 0)
                            }
                        },
                    })
                    if (!isEffect && !isVanished) majorCutinShown = true
                    break
                }
                case "countUp": {
                    // 裏返りで増えた分は、その演出の中で飛ばす
                    if (newEvents.some((f) => f.type === "flip" && f.instanceId === ev.sourceInstanceId)) break
                    // カウント増加の光の粒は操作やほかの演出を待たせず、その場で重ねて飛ばす（VFX_REBIRTH.md §1）
                    const originPos = ev.sourceInstanceId ? (snap.current.cardRects.get(ev.sourceInstanceId) ?? null) : null
                    playCountUpVfx(view, ev, mode, originPos)
                    break
                }
                case "kongenKaiki": {
                    const toCard = master(ev.toCardId)
                    const name = displayCardName(toCard)
                    const originPos = snap.current.cardRects.get(ev.fromInstanceId) ?? null
                    queue.push({
                        badge: tr`根幻回帰`,
                        label: name,
                        tone: "purple",
                        holdMs: mode === "minimal" ? 600 : KONGEN_TOTAL_MS + (flipTravels(ev.fromCardId, ev.toCardId) ? REBIRTH_TRAVEL_MS : 0),
                        noStretch: true,
                        derived: markDerived(),
                        run: () => playKongenKaikiVfx(view, ev, mode, originPos),
                    })
                    majorCutinShown = true
                    break
                }
                default:
                    break
            }
        }

        // 4.5 【強襲】のコスト支払い完了検出：新たに疲労したネクサス＋同じ陣営の【強襲】スピリット回復が起きた瞬間に
        //     そのネクサスから回復したスピリットへエネルギービームを飛ばす
        const newlyRestedNexuses = allInsts.filter(
            (item) => item.kind === "nexus" && item.inst.isRested && !snap.current.restedIds.has(item.inst.instanceId),
        )
        if (newlyRestedNexuses.length > 0) {
            const addedLogText = view.log.length > snap.current.logLen ? view.log.slice(snap.current.logLen).join("\n") : ""
            for (const nex of newlyRestedNexuses) {
                const refreshedKyoshu = allInsts.find(
                    (item) =>
                        item.pid === nex.pid &&
                        (item.kind === "spirit" || item.kind === "ultimate") &&
                        !item.inst.isRested &&
                        spiritHasKeyword(view, item.pid, item.inst, "kyoshu") &&
                        (snap.current.restedIds.has(item.inst.instanceId) ||
                            view.battle?.attackerInstanceId === item.inst.instanceId ||
                            addedLogText.includes("回復")),
                )
                if (refreshedKyoshu) {
                    const spCard = master(refreshedKyoshu.inst.cardId)
                    const nexCard = master(nex.inst.cardId)
                    const isMine = refreshedKyoshu.pid === view.you
                    queue.push({
                        badge: tr`強襲`,
                        label: displayCardName(spCard),
                        detail: tr`${displayCardName(nexCard)}を疲労させて回復`,
                        tone: "crimson",
                        holdMs: 960,
                        derived: markDerived(),
                        run: () => playKeywordVfx("kyoshu", displayCardName(spCard), isMine, mode, refreshedKyoshu.inst.instanceId, "【強襲】", nex.inst.instanceId),
                    })
                    keywordShownThisFrame = true
                    break
                }
            }
        }

        // 4.6 バーストの破棄（効果・上書き）・セットの検出（発動演出が出た枠や公開済みバーストの解決終了は除外）
        const addedLogsForBurst = view.log.length > snap.current.logLen ? view.log.slice(snap.current.logLen) : []
        for (const pid of ["p1", "p2"] as const) {
            const pv = view.players[pid]
            const isMine = pid === view.you
            const prevSet = snap.current.burstSet[pid]
            const currSet = pv.burstSet
            const prevCardId = snap.current.burstCardId[pid]
            const prevRevealed = snap.current.burstRevealed[pid]
            const hadBurstActivation = newEvents.some((e) => e.type === "burst" && e.pid === pid)
            const addedTrash = pv.trashCards.slice(snap.current.trashLen[pid])

            // 両プレイヤーが同名（合言葉ルームの既定名など）でも同じログ行で2回発火しないよう、本人の盤面変化と合わせて判定する（#1500）
            const didDiscard = addedTrash.length > 0 || (prevSet && !currSet)
            const overwritePrefix = `${pv.name}は既にセットしていたバースト（`
            const overwriteLine = prevSet && addedTrash.length > 0
                ? addedLogsForBurst.find((l) => l.startsWith(overwritePrefix) && l.endsWith("）をトラッシュに置いた。"))
                : undefined
            const overwriteName = overwriteLine
                ? overwriteLine.slice(overwritePrefix.length, -"）をトラッシュに置いた。".length)
                : null

            const effectDiscardLogged = didDiscard && addedLogsForBurst.some(
                (l) =>
                    l.endsWith(`：${pv.name}のバーストを破棄した。`) ||
                    (l.startsWith(`${pv.name}は`) && l.endsWith("のコストとして自分のバーストを破棄した。")),
            )

            const stateDiscarded = prevSet && !currSet && !hadBurstActivation && !prevRevealed && addedTrash.length > 0

            if (overwriteName !== null || effectDiscardLogged || stateDiscarded) {
                let discardedCard: CardData | null = null
                if (overwriteName !== null) {
                    const matchId =
                        (prevCardId !== null && master(prevCardId).name === overwriteName ? prevCardId : null) ??
                        [...addedTrash].reverse().find((id) => master(id).name === overwriteName) ??
                        prevCardId
                    if (matchId) discardedCard = master(matchId)
                } else {
                    const matchId =
                        prevCardId ??
                        [...addedTrash].reverse().find((id) => master(id).effects.some((e) => e.kind === "burst")) ??
                        addedTrash[addedTrash.length - 1] ??
                        null
                    if (matchId) discardedCard = master(matchId)
                }
                const discardName = discardedCard ? displayCardName(discardedCard) : (overwriteName ?? tr`バースト`)
                const holdTrash = addedTrash.length > 0
                holdDeferredStat(pid, "burst", 1, isMine ? (prevCardId ?? discardedCard?.cardId) : undefined)
                if (holdTrash) holdDeferredStat(pid, "trash", 1)
                deferredHeld = true
                queue.push({
                    badge: tr`バースト破棄`,
                    label: discardName,
                    tone: "crimson",
                    holdMs: 1120,
                    noStretch: true,
                    derived: markDerived(),
                    run: () => {
                        releaseDeferredStat(pid, "burst", 1)
                        if (holdTrash) releaseDeferredStat(pid, "trash", 1)
                        playBurstDiscardVfx(discardedCard, discardName, isMine)
                    },
                })
            }

            const burstSetLogged = addedLogsForBurst.some((l) => l === `${pv.name}はバーストをセットした。`)
            const didBurstSet = currSet && (!prevSet || overwriteName !== null)
            if (didBurstSet && ((!prevSet && currSet) || burstSetLogged)) {
                const showCenterNotice = burstSetLogged && mode === "on" && !majorCutinShown && isIdle
                queue.push({
                    badge: tr`バーストセット`,
                    label: sideWord(isMine, tr`自分`),
                    tone: "gold",
                    holdMs: 780,
                    noStretch: true,
                    derived: markDerived(),
                    run: () => {
                        playBurstSetVfx(isMine)
                        if (showCenterNotice) {
                            showPhaseRibbon(
                                isSpectating() ? tr`${sideWord(isMine, "")}がバーストをセット` : isMine ? tr`バーストをセット` : tr`相手がバーストをセット`,
                                tr`${sideWord(isMine, tr`あなた`)}のバースト`,
                                "burst",
                                true,
                            )
                        }
                    },
                })
            }
        }

        // 5. ログ差分から、個別 effect イベントを経由しないキーワード発動（【呪撃】【光芒】【超覚醒】【転召】【氷壁】【分身】【神速】等）を拾う
        if (!keywordShownThisFrame && view.log.length > snap.current.logLen) {
            const addedLogs = view.log.slice(snap.current.logLen)
            for (const line of addedLogs) {
                // 不発メッセージは演出を出さない
                if (line.includes("いなかった") || line.includes("しなかった") || line.includes("できなかった") || line.includes("持たない") || line.includes("防いだ")) continue
                const kw = detectKeywordFromText(line)
                if (!kw || PASSIVE_KEYWORDS.has(kw) || kw === "kyoshu") continue
                const myName = view.players[view.you].name
                const actorIsMine = myName ? line.includes(myName) : view.turnPlayer === view.you
                const kwLabel = trText(KEYWORDS[kw].label)
                const srcName = keywordSourceName(line, [view.players.p1.name, view.players.p2.name]) || kwLabel
                queue.push({
                    badge: kwLabel,
                    label: srcName,
                    tone: kw === "soku" || kw === "bofu" ? "green" : kw === "fushi" || kw === "jugeki" ? "purple" : "gold",
                    holdMs: 900,
                    derived: markDerived(),
                    run: () => playKeywordVfx(kw, srcName, actorIsMine, mode),
                })
                keywordShownThisFrame = true
                break
            }
        }

        if (deferredHeld) notifyDeferredStats()
        if (queue.length > 0) {
            enqueueVfxSteps(queue, false)
        }

        // 5.5 効果・コストによる疲労、コア減少、Lv/BP低下をその場で短くまとめて出す（#1031）
        //     コア減少と Lv/BP 低下は、効果の出来事（または効果の選択解決）が起きたフレームだけ出し、
        //     さらに自分の手動操作・支払いで減ったコア分（consumeOwnCoreSpend）は差し引く。
        //     キューの空きを待つと変化から 600ms 以上遅れることがあるため、変化したフレームで即座に出す
        const hasEffectEvent = newEvents.some(
            (e) => e.type === "effect" || e.type === "magic" || e.type === "burst" || e.type === "burstMagicEffect" || e.type === "uTrigger",
        )
        const resolvedEffectChoice = snap.current.pendingChoiceIsEffect && currChoiceSnap.key !== snap.current.pendingChoiceKey
        const allowCoreDropVfx = hasEffectEvent || resolvedEffectChoice
        const attackDeclaredThisFrame = currentBattleKey !== null && currentBattleKey !== snap.current.battleKey && !takenOver
        const blockDeclaredThisFrame = currentBlockerId !== null && currentBlockerId !== snap.current.blockerId
        const grandwalkerIds = new Set([...view.players.p1.field.grandwalkers, ...view.players.p2.field.grandwalkers].map((gw) => gw.instanceId))
        for (const [instanceId, curr] of currentCardStates) {
            const prev = snap.current.cardStates.get(instanceId)
            if (!prev) continue
            const isSelfAttack = attackDeclaredThisFrame && view.battle?.attackerInstanceId === instanceId
            const isSelfBlock = blockDeclaredThisFrame && currentBlockerId === instanceId
            const newlyRested = !prev.rested && curr.rested && !isSelfAttack && !isSelfBlock
            const newlyHeavyRested = !prev.heavyRested && curr.heavyRested
            const rawCoreLoss = prev.cores > curr.cores ? prev.cores - curr.cores : 0
            const ownCoreSpent = rawCoreLoss > 0 ? consumeOwnCoreSpend(instanceId, rawCoreLoss) : 0
            const coreLoss = allowCoreDropVfx ? Math.max(0, rawCoreLoss - ownCoreSpent) : 0
            const coreGain = grandwalkerIds.has(instanceId) ? Math.max(0, curr.cores - prev.cores) : 0
            const pureOwnSpend = ownCoreSpent > 0 && coreLoss === 0
            const lvDrop = allowCoreDropVfx && !pureOwnSpend && prev.lv > curr.lv ? { from: prev.lv, to: curr.lv } : null
            const bpDrop = allowCoreDropVfx && !pureOwnSpend && prev.bp !== null && curr.bp !== null && prev.bp > curr.bp ? { from: prev.bp, to: curr.bp } : null
            if (newlyRested || newlyHeavyRested || coreLoss > 0 || coreGain > 0 || lvDrop || bpDrop) {
                playCardStateChangeVfx(instanceId, {
                    rested: newlyRested,
                    heavyRested: newlyHeavyRested,
                    coreLoss,
                    coreGain,
                    lvDrop,
                    bpDrop,
                })
            }
        }
        pruneOwnCoreSpends(currentFieldIds)

        // 6. ターン切替 / アタックステップ突入帯（重要カットインと重ならないときのみ。選ぶものが無いときは画面中央、選択・効果処理中は上部に控えめに出す。#1007）
        if (mode === "on" && !majorCutinShown && (queue.length === 0 || !isIdle)) {
            if (view.turn !== snap.current.turn) {
                const mine = view.turnPlayer === view.you
                showPhaseRibbon(tr`${sideWord(mine, tr`あなた`)}のターン`, tr`ターン ${view.turn}`, mine ? "mine" : "opp", isIdle)
            } else if (view.phase === "attack" && snap.current.phase !== "attack") {
                showPhaseRibbon(tr`アタックステップ`, isSpectating() ? tr`${view.players[view.turnPlayer].name}の攻撃` : view.turnPlayer === view.you ? tr`攻撃フェイズ` : tr`防御フェイズ`, "attack", isIdle)
            }
        }
    }

    snap.current = {
        initialized: true,
        turn: view.turn,
        phase: view.phase,
        logLen: view.log.length,
        fieldIds: currentFieldIds,
        restedIds: currentRestedIds,
        cardStates: currentCardStates,
        pendingChoiceKey: currChoiceSnap.key,
        pendingChoiceIsEffect: currChoiceSnap.isEffect,
        battleKey: currentBattleKey,
        blockerId: currentBlockerId,
        cardRects: captureCardRects(allInsts),
        burstSet: { p1: view.players.p1.burstSet, p2: view.players.p2.burstSet },
        burstCardId: { p1: view.players.p1.burst, p2: view.players.p2.burst },
        burstRevealed: { p1: view.players.p1.burstRevealed, p2: view.players.p2.burstRevealed },
        trashLen: { p1: view.players.p1.trashCards.length, p2: view.players.p2.trashCards.length },
        soulCore: { p1: view.players.p1.soulCore, p2: view.players.p2.soulCore },
    }
}
