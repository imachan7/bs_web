// PC専用「演出テストパネル」（開いたまま各演出をワンクリックで連続再生できる）
import { isDevHost } from "../pcThemeSwitcher"
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { classifyEffectEvent, playAttackDeclaration, playBlockClash, playCardEffectTrigger, playDrawVfx, playLifeDamageVfx, playRevealCardsVfx, showPhaseRibbon } from "./battle"
import { playBurstActivationVfx } from "./burst"
import { SignatureSpec, snap } from "./common"
import { PASSIVE_KEYWORDS, detectKeywordFromText, playKeywordVfx } from "./keywords"
import { playMagicCastVfx } from "./magic"
import { VfxQueueStep, captureCardRects, cardElementById, collectFieldInstances, currentVfxMode, enqueueVfxSteps, isPcVfxEnabled, primaryColorOf, resolveAceSpec, secondaryColorOf } from "./queue"
import { playBounceToHandVfx, playDeckMillVfx, playDestroyVfx, playReturnToDeckVfx, resolveLeaveOrigin } from "./removal"
import { playLandingPulse, showAceSummonCutin } from "./summon"
import { previewBattleVfx } from "./sync"
import { playUltimateTriggerVfx } from "./uTrigger"

// 8. PC専用「演出テストパネル」（開いたまま各演出をワンクリックで連続再生できる）
// ---------------------------------------------------------------------------
export interface StudioSection {
    title: string
    items: ReadonlyArray<{ id: string; label: string; tone?: string }>
}

export const STUDIO_SECTIONS: readonly StudioSection[] = [
    {
        title: "連続自動処理（順番再生）",
        items: [
            { id: "chain-magic-destroy", label: "4連続：マジック→破壊→破壊時→ドロー", tone: "purple" },
            { id: "chain-demo", label: "4連続：UT→破壊→バースト→被弾", tone: "gold" },
            { id: "chain-summon", label: "4連続：召喚→召喚時→オープン→ドロー", tone: "gold" },
            { id: "chain-combo", label: "3連続：神速→暴風→手札戻し", tone: "green" },
        ],
    },
    {
        title: "召喚カットイン",
        items: [
            { id: "summon-nova", label: "ジークヴルム・ノヴァ", tone: "red" },
            { id: "summon-darknova", label: "ダークヴルム・ノヴァ", tone: "purple" },
            { id: "summon-hououga", label: "天帝ホウオウガ", tone: "green" },
            { id: "summon-ragna", label: "ラグナ・ロック", tone: "white" },
            { id: "summon-mika", label: "大天使ミカファール", tone: "yellow" },
            { id: "summon-castle", label: "キャッスル・ゴレム", tone: "blue" },
            { id: "summon-yamato", label: "ヤマト・フリード", tone: "red" },
            { id: "summon-kenjin-brave", label: "剣刃ブレイヴ（紋章）", tone: "red" },
            { id: "summon-normal", label: "通常召喚リング" },
        ],
    },
    {
        title: "バースト発動（6色別）",
        items: [
            { id: "burst-red", label: "バースト：赤", tone: "red" },
            { id: "burst-purple", label: "バースト：紫", tone: "purple" },
            { id: "burst-green", label: "バースト：緑", tone: "green" },
            { id: "burst-white", label: "バースト：白", tone: "white" },
            { id: "burst-yellow", label: "バースト：黄", tone: "yellow" },
            { id: "burst-blue", label: "バースト：青", tone: "blue" },
            { id: "burst-opp", label: "相手バースト発動", tone: "white" },
            { id: "burst-magic", label: "バースト後マジック", tone: "gold" },
        ],
    },
    {
        title: "アルティメットトリガー",
        items: [
            { id: "ut-hit", label: "UT：ヒット", tone: "gold" },
            { id: "ut-miss", label: "UT：ヒットしない", tone: "white" },
            { id: "ut-guard", label: "UT：ガード", tone: "blue" },
            { id: "ut-double", label: "UT：2枚めくり", tone: "crimson" },
        ],
    },
    {
        title: "マジック",
        items: [
            { id: "magic-flash", label: "フラッシュマジック", tone: "gold" },
            { id: "magic-main", label: "メインマジック", tone: "red" },
        ],
    },
    {
        title: "アタック・バトル・被弾",
        items: [
            { id: "attack-normal", label: "通常アタック" },
            { id: "attack", label: "エースアタック", tone: "gold" },
            { id: "block-clash", label: "ブロック＆BP激突", tone: "gold" },
            { id: "effect-trigger", label: "アタック時効果タグ" },
            { id: "life-opp", label: "相手ライフ -1", tone: "crimson" },
            { id: "life-self", label: "自分ライフ -1", tone: "crimson" },
            { id: "phase-turn", label: "ターン開始帯" },
            { id: "phase-attack", label: "アタックステップ帯", tone: "crimson" },
        ],
    },
    {
        title: "キーワード効果",
        items: [
            { id: "kw:clash", label: "【激突】", tone: "red" },
            { id: "kw:soku", label: "【神速】", tone: "green" },
            { id: "kw:batto", label: "【抜刀】", tone: "gold" },
            { id: "kw:bofu", label: "【暴風】", tone: "green" },
            { id: "kw:funsai", label: "【粉砕】", tone: "blue" },
            { id: "kw:awaken", label: "【覚醒】", tone: "red" },
            { id: "kw:superAwaken", label: "【超覚醒】", tone: "gold" },
            { id: "kw:fushi", label: "【不死】", tone: "purple" },
            { id: "kw:jugeki", label: "【呪撃】", tone: "purple" },
            { id: "kw:seimei", label: "【聖命】", tone: "yellow" },
            { id: "kw:kyoshu", label: "【強襲】", tone: "red" },
            { id: "kw:hyoheki", label: "【氷壁】", tone: "white" },
            { id: "kw:kobo", label: "【光芒】", tone: "yellow" },
            { id: "kw:tensho", label: "【転召】", tone: "gold" },
            { id: "kw:rensa", label: "【連鎖】", tone: "gold" },
            { id: "kw:kyoka", label: "【強化】", tone: "red" },
            { id: "kw:bunshin", label: "【分身】", tone: "green" },
        ],
    },
    {
        title: "創界神・煌臨",
        items: [
            { id: "vfx-oracle", label: "《神託》コア飛来", tone: "gold" },
            { id: "vfx-kaihou", label: "【界放】コア放出", tone: "red" },
            { id: "vfx-kourin", label: "《煌臨》", tone: "gold" },
        ],
    },
    {
        title: "転醒",
        items: [
            { id: "vfx-rebirth", label: "《転醒》", tone: "red" },
            { id: "vfx-rokuten", label: "《六天転醒》", tone: "blue" },
            { id: "vfx-kongen", label: "【根幻回帰】", tone: "purple" },
            { id: "vfx-rebirth-vanish", label: "転醒して消滅", tone: "blue" },
        ],
    },
    {
        title: "破壊・消滅・領域移動・ドロー",
        items: [
            { id: "removal-destroy", label: "破壊（X字斬撃）", tone: "crimson" },
            { id: "removal-vanish", label: "消滅（破線消散）", tone: "blue" },
            { id: "effect-destroy", label: "破壊時効果プレート", tone: "purple" },
            { id: "removal-bounce", label: "手札に戻す", tone: "blue" },
            { id: "removal-deck-top", label: "デッキ上へ戻す", tone: "gold" },
            { id: "removal-deck-bottom", label: "デッキ下へ戻す", tone: "gold" },
            { id: "removal-mill", label: "デッキ破棄 ×5", tone: "blue" },
            { id: "draw-vfx", label: "ドロー (+2枚)", tone: "blue" },
            { id: "soul-shatter", label: "ソウルコア除外（割れる）", tone: "gold" },
            { id: "reveal-vfx", label: "カードオープン (×3)", tone: "gold" },
        ],
    },
]

export function toggleVfxTestPanel(forceOpen?: boolean): void {
    const panel = ensureVfxTestPanel()
    if (!panel) return
    const nextOpen = forceOpen ?? panel.classList.contains("hidden")
    panel.classList.toggle("hidden", !nextOpen)
    if (nextOpen) {
        document.getElementById("status-bar")?.classList.remove("menu-open")
        document.getElementById("btn-status-menu")?.setAttribute("aria-expanded", "false")
    }
    const btn = document.getElementById("btn-vfx-studio")
    if (btn) btn.setAttribute("aria-expanded", String(nextOpen))
}

export let studioAutoHideTimer: number | null = null
export let studioAutoHideEnabled = true

// 演出再生中、テストパネルを一時的に退避して盤面の隅（自分のライフ・バースト枠等）まで完全に視認できるようにする
export function flashHideStudioForDemo(kind: string): void {
    if (!studioAutoHideEnabled) return
    const panel = document.getElementById("pc-vfx-studio")
    if (!panel || panel.classList.contains("hidden")) return
    const duration =
        kind === "chain-demo" ? 6200
            : kind === "chain-magic-destroy" ? 4400
                : kind === "chain-summon" ? 4900
                    : kind === "chain-combo" ? 3150
                        : kind.startsWith("ut-") ? 2500
                            : kind.startsWith("burst") ? 2280
                                : kind.startsWith("summon") && kind !== "summon-normal" ? 1600
                                    : kind === "vfx-kourin" ? 1900
                                        : kind === "vfx-rebirth" || kind === "vfx-rokuten" ? 1700
                                            : kind === "vfx-rebirth-vanish" ? 1600
                                                : kind === "vfx-kongen" ? 1300
                                        : kind.startsWith("magic") ? 1400
                                            : 1250
    panel.classList.add("playing-hidden")
    if (studioAutoHideTimer !== null) window.clearTimeout(studioAutoHideTimer)
    studioAutoHideTimer = window.setTimeout(() => {
        panel.classList.remove("playing-hidden")
        studioAutoHideTimer = null
    }, duration)
}

export function ensureVfxTestPanel(): HTMLElement | null {
    const host = document.getElementById("game")
    if (!host) return null
    let panel = document.getElementById("pc-vfx-studio") as HTMLElement | null
    if (panel) return panel

    panel = document.createElement("aside")
    panel.id = "pc-vfx-studio"
    panel.className = "pc-vfx-studio hidden"
    panel.setAttribute("aria-label", "バトル演出テストパネル")

    const header = document.createElement("div")
    header.className = "pc-vfx-studio-head"

    const heading = document.createElement("div")
    heading.className = "pc-vfx-studio-title"
    heading.textContent = "演出テスト"

    const sideBtn = document.createElement("button")
    sideBtn.type = "button"
    sideBtn.className = "pc-vfx-studio-mini"
    sideBtn.textContent = "右へ"
    sideBtn.title = "パネルを左右に切り替え"
    sideBtn.addEventListener("click", () => {
        const right = panel!.classList.toggle("dock-right")
        sideBtn.textContent = right ? "左へ" : "右へ"
    })

    const closeBtn = document.createElement("button")
    closeBtn.type = "button"
    closeBtn.className = "pc-vfx-studio-close"
    closeBtn.setAttribute("aria-label", "演出テストを閉じる")
    closeBtn.textContent = "×"
    closeBtn.addEventListener("click", () => toggleVfxTestPanel(false))

    header.append(heading, sideBtn, closeBtn)

    // 再生中にパネルを自動退避するスイッチ（左端のライフ・バースト演出を遮らないため既定ON）
    const optBar = document.createElement("label")
    optBar.className = "pc-vfx-studio-opt"
    const chk = document.createElement("input")
    chk.type = "checkbox"
    chk.checked = true
    chk.addEventListener("change", () => {
        studioAutoHideEnabled = chk.checked
        if (!studioAutoHideEnabled) panel!.classList.remove("playing-hidden")
    })
    const optText = document.createElement("span")
    optText.textContent = "再生中だけパネルを隠して全体を見る"
    optBar.append(chk, optText)

    const body = document.createElement("div")
    body.className = "pc-vfx-studio-body"

    for (const sec of STUDIO_SECTIONS) {
        const group = document.createElement("section")
        group.className = "pc-vfx-studio-group"

        const h = document.createElement("h3")
        h.textContent = sec.title
        group.appendChild(h)

        const grid = document.createElement("div")
        grid.className = "pc-vfx-studio-grid"
        for (const item of sec.items) {
            const b = document.createElement("button")
            b.type = "button"
            b.className = `pc-vfx-studio-btn${item.tone ? ` tone-${item.tone}` : ""}`
            b.dataset.vfxDemo = item.id
            b.textContent = item.label
            b.addEventListener("click", () => {
                flashHideStudioForDemo(item.id)
                previewBattleVfx(item.id)
            })
            grid.appendChild(b)
        }
        group.appendChild(grid)
        body.appendChild(group)
    }

    panel.append(header, optBar, body)
    host.appendChild(panel)
    return panel
}

export function installVfxTestPanel(): void {
    // 演出テストは手元の開発環境だけ（本番に出さない。2026-12-03 ユーザー指示）
    if (!isDevHost()) {
        document.getElementById("btn-vfx-studio")?.remove()
        document.getElementById("btn-open-vfx-studio")?.closest(".vfx-preview-row")?.remove()
        return
    }
    const toggleBtn = document.getElementById("btn-vfx-studio")
    toggleBtn?.addEventListener("click", () => toggleVfxTestPanel())

    const openFromSettings = document.getElementById("btn-open-vfx-studio")
    openFromSettings?.addEventListener("click", () => {
        document.getElementById("display-settings")?.classList.add("hidden")
        document.getElementById("btn-display-settings")?.setAttribute("aria-expanded", "false")
        toggleVfxTestPanel(true)
    })
}
