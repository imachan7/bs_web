// キーワード効果ごとの専用演出（激突・神速・暴風・呪撃・粉砕・覚醒・聖命・強襲・装甲・氷壁・光芒 等）
import type { CardData, CardInstance, Color, GameEvent, GameView, Keyword, PlayerId } from "../../../../server/src/type"
import { CARD_TYPE_LABELS } from "../../../../data/constants"
import { tr, trText } from "../../../../shared/i18n"
import { effectiveBp, instColors, instanceSymbolUnits, KEYWORDS, spiritHasKeyword } from "../../../../shared/rules"
import { cardImageUrl } from "../../cardArt"
import { master } from "../../renderer"
import { getAllDeckCoverIds, SYMBOL_IMG } from "../deckVisuals"
import { blockObligationReason } from "../infoPanels"
import { KEYWORD_LABEL_LOOKUP, KEYWORD_VFX_MAP, VfxMode, activeKeywordBannerTimer } from "./common"
import { cardElementById, centerInBoard, ensureLayers } from "./queue"
import { buildBattoDrawEffect, drawBofuVortexSvg, drawCurvedReturnArc, drawKyoshuEnergyBeam, drawSokuZipTrail } from "./removal"

// スマホでは同時に出す粒・残像を減らす（2026-12-03 ユーザー指摘：演出が重い）
const mobile = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }

// 4. キーワード効果ごとの専用演出（激突・神速・暴風・呪撃・粉砕・覚醒・聖命・強襲・装甲・氷壁・光芒 等）
// ---------------------------------------------------------------------------
export function detectKeywordFromText(text: string): Keyword | null {
    if (!text.includes("【")) return null
    for (const { kw, label } of KEYWORD_LABEL_LOOKUP) {
        if (text.includes(`【${label}】`) || text.includes(`【${label}：`) || text.includes(`【${label}:`)) {
            return kw
        }
    }
    return null
}

// 常在効果キーワードは発動演出を出さない
export const PASSIVE_KEYWORDS = new Set<Keyword>(["armor", "heavyArmor", "superArmor", "superHeavyArmor", "psArmor", "vpsArmor", "tpArmor", "danmaku", "meisai"])

export function playKeywordVfx(
    kw: Keyword,
    sourceName: string,
    actorIsMine: boolean,
    mode: VfxMode,
    sourceInstanceId?: string,
    explicitHeading?: string,
    originInstanceId?: string,
): void {
    if (PASSIVE_KEYWORDS.has(kw)) return
    const layers = ensureLayers()
    if (!layers) return

    const spec = KEYWORD_VFX_MAP[kw]
    if (!spec) return
    const cardEl = sourceInstanceId ? cardElementById(sourceInstanceId) : null
    const cardPos = cardEl ? centerInBoard(cardEl) : null

    // 1. 発動元カードのハイライト＆専用モーション
    if (cardEl) {
        const cls = `vfx-kw-card-${spec.style}`
        cardEl.classList.remove(cls)
        void cardEl.offsetWidth
        cardEl.classList.add(cls)
        cardEl.style.setProperty("--vfx-kw-color", spec.color)
        window.setTimeout(() => cardEl.classList.remove(cls), 820)
    }

    // 2. キーワード種別ごとの盤面専用エフェクト
    switch (spec.style) {
        case "clash": {
            // 【激突】：相手スピリット欄へ強制ロックの紅枠フラッシュ＋交差衝撃波
            const oppZone = document.getElementById(actorIsMine ? "opp-spirits" : "my-spirits")
            if (oppZone) {
                oppZone.classList.remove("vfx-zone-clash")
                void oppZone.offsetWidth
                oppZone.classList.add("vfx-zone-clash")
                window.setTimeout(() => oppZone.classList.remove("vfx-zone-clash"), 850)
                const zPos = centerInBoard(oppZone)
                if (zPos) {
                    const mark = document.createElement("div")
                    mark.className = "pc-vfx-kw-clash-lock"
                    mark.style.left = `${zPos.x}px`
                    mark.style.top = `${zPos.y}px`
                    layers.overlay.appendChild(mark)
                    window.setTimeout(() => mark.remove(), 920)
                }
            }
            break
        }
        case "ambush": {
            // 【神速】【烈神速】：手札から盤面へ一気に割り込んで突然着地する急襲演出
            const handEl = actorIsMine
                ? document.getElementById("hand")
                : (document.querySelector("#opponent-area .opp-hand-area") ?? document.getElementById("opp-info"))
            const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const dest = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)
            const origin = handEl ? centerInBoard(handEl) : (dest ? { x: dest.x, y: actorIsMine ? window.innerHeight - 40 : 40 } : null)

            if (origin && dest) {
                // 手札→着地点への鋭い疾風軌跡（SVG）
                drawSokuZipTrail(layers.svg, origin.x, origin.y, dest.x, dest.y, spec.color)

                // 手札から飛び出す残像カード（スマホは1枚に減らす）
                for (let i = 0; i < (mobile.matches ? 1 : 3); i++) {
                    const phantom = document.createElement("div")
                    phantom.className = `pc-vfx-soku-phantom trail-${i}`
                    phantom.style.setProperty("--vfx-kw-color", spec.color)
                    phantom.style.setProperty("--sx", `${origin.x}px`)
                    phantom.style.setProperty("--sy", `${origin.y}px`)
                    phantom.style.setProperty("--ex", `${dest.x}px`)
                    phantom.style.setProperty("--ey", `${dest.y}px`)
                    layers.overlay.appendChild(phantom)
                    window.setTimeout(() => phantom.remove(), 580)
                }

                // 着地瞬間の割り込み衝撃（十字閃光＋衝撃ダイヤ＋水平風切り線）
                const impact = document.createElement("div")
                impact.className = "pc-vfx-soku-impact"
                impact.style.left = `${dest.x}px`
                impact.style.top = `${dest.y}px`
                impact.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(impact)
                window.setTimeout(() => impact.remove(), 760)
            }
            break
        }
        case "batto": {
            // 【抜刀】：実物の刀は描かず、鯉口の閃光→一直線に伸びる白刃の光条→刃先の煌めきをエフェクトのみで表現
            const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const target = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)
            const cx = target ? target.x : window.innerWidth * 0.5
            const cy = target ? target.y : window.innerHeight * 0.52

            const stage = buildBattoDrawEffect(cx, cy)
            layers.overlay.appendChild(stage)
            window.setTimeout(() => stage.remove(), 980)
            break
        }
        case "speed": {
            // 【分身】【響走】【Fチェンジ】：高速スピードスラッシュ線
            const slash = document.createElement("div")
            slash.className = "pc-vfx-kw-speed-lines"
            slash.style.setProperty("--vfx-kw-color", spec.color)
            if (cardPos) slash.style.top = `${cardPos.y}px`
            layers.overlay.appendChild(slash)
            window.setTimeout(() => slash.remove(), 680)
            break
        }
        case "gale": {
            // 【暴風】：相手スピリット欄を翠の渦巻き疾風が吹き抜け、スピリットを煽って疲労させる演出
            const targetZone = document.getElementById(actorIsMine ? "opp-spirits" : "my-spirits")
            const zPos = targetZone ? centerInBoard(targetZone) : null
            if (zPos) {
                drawBofuVortexSvg(layers.svg, zPos.x, zPos.y, Math.max(420, zPos.rect.width * 0.92))
            }
            if (targetZone) {
                const cards = targetZone.querySelectorAll<HTMLElement>(".card")
                cards.forEach((el, idx) => {
                    el.classList.remove("vfx-bofu-blown")
                    void el.offsetWidth
                    el.style.animationDelay = `${idx * 55}ms`
                    el.classList.add("vfx-bofu-blown")
                    window.setTimeout(() => {
                        el.classList.remove("vfx-bofu-blown")
                        el.style.animationDelay = ""
                    }, 760)
                })
            }
            break
        }
        case "curse": {
            // 【呪撃】【呪滅撃】【操霊】：紫黒の十字呪印スラッシュ
            const cx = cardPos ? cardPos.x : window.innerWidth / 2
            const cy = cardPos ? cardPos.y : window.innerHeight * 0.43
            const curse = document.createElement("div")
            curse.className = "pc-vfx-kw-curse"
            curse.style.left = `${cx}px`
            curse.style.top = `${cy}px`
            layers.overlay.appendChild(curse)
            window.setTimeout(() => curse.remove(), 820)
            break
        }
        case "crush": {
            // 【粉砕】【大粉砕】【水流】：相手デッキに蒼い粉砕ショック枠
            const oppDeck = document.getElementById(actorIsMine ? "mat-deck-opp" : "mat-deck-self")
            if (oppDeck) {
                oppDeck.classList.remove("vfx-deck-mill")
                void oppDeck.offsetWidth
                oppDeck.classList.add("vfx-deck-mill")
                window.setTimeout(() => oppDeck.classList.remove("vfx-deck-mill"), 700)
                const dPos = centerInBoard(oppDeck)
                if (dPos) {
                    const shatter = document.createElement("div")
                    shatter.className = "pc-vfx-kw-crush"
                    shatter.style.left = `${dPos.x}px`
                    shatter.style.top = `${dPos.y}px`
                    layers.overlay.appendChild(shatter)
                    window.setTimeout(() => shatter.remove(), 780)
                }
            }
            break
        }
        case "awaken": {
            // 【覚醒】【超覚醒】【Re覚醒】【強化】：リザーブ＆盤面から光のコア粒が飛来・収束 → 紅金の覚醒バースト
            const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const dest = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)
            const reserveEl = document.getElementById(actorIsMine ? "mat-reserve-self" : "mat-reserve-opp")
            const resPos = reserveEl ? centerInBoard(reserveEl) : null

            if (dest) {
                const sources: Array<{ x: number; y: number }> = []
                if (resPos) {
                    sources.push(
                        { x: resPos.x - 16, y: resPos.y - 6 },
                        { x: resPos.x + 12, y: resPos.y + 8 },
                        { x: resPos.x - 4, y: resPos.y + 14 },
                        { x: resPos.x + 18, y: resPos.y - 10 },
                    )
                }
                // 周囲のフィールドからもコア粒を集結させる（スマホは出さない）
                if (!mobile.matches) {
                    sources.push(
                        { x: dest.x - 155, y: dest.y + 34 },
                        { x: dest.x + 150, y: dest.y + 28 },
                        { x: dest.x + 115, y: dest.y - 46 },
                    )
                }

                if (resPos) {
                    drawCurvedReturnArc(layers.svg, resPos.x, resPos.y, dest.x, dest.y, "#F0C96A", "deck")
                }

                sources.forEach((src, i) => {
                    const orb = document.createElement("div")
                    orb.className = "pc-vfx-awaken-orb"
                    orb.style.setProperty("--sx", `${src.x}px`)
                    orb.style.setProperty("--sy", `${src.y}px`)
                    orb.style.setProperty("--ex", `${dest.x}px`)
                    orb.style.setProperty("--ey", `${dest.y}px`)
                    orb.style.animationDelay = `${i * 34}ms`
                    layers.overlay.appendChild(orb)
                    window.setTimeout(() => orb.remove(), 760)
                })

                // コア集結の瞬間に立ち上る紅金の収束柱＋衝撃リング
                const pillar = document.createElement("div")
                pillar.className = "pc-vfx-kw-awaken"
                pillar.style.left = `${dest.x}px`
                pillar.style.top = `${dest.y}px`
                pillar.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(pillar)
                window.setTimeout(() => pillar.remove(), 980)

                const burst = document.createElement("div")
                burst.className = "pc-vfx-awaken-burst"
                burst.style.left = `${dest.x}px`
                burst.style.top = `${dest.y}px`
                burst.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(burst)
                window.setTimeout(() => burst.remove(), 960)
            }
            break
        }
        case "holy": {
            // 【聖命】：発動元→自分のライフポッドへの金色回復軌跡＋光輪＋「+1 ライフ回復」浮上
            const myLife = document.getElementById(actorIsMine ? "mat-life-self" : "mat-life-opp")
            const lPos = myLife ? centerInBoard(myLife) : null
            const srcPos = cardPos ?? (() => {
                const area = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
                return area ? centerInBoard(area) : null
            })()
            if (myLife) {
                myLife.classList.remove("vfx-life-heal")
                void myLife.offsetWidth
                myLife.classList.add("vfx-life-heal")
                window.setTimeout(() => myLife.classList.remove("vfx-life-heal"), 820)
            }
            if (srcPos && lPos) {
                drawCurvedReturnArc(layers.svg, srcPos.x, srcPos.y, lPos.x, lPos.y, "#F0CB5A", "deck")
            }
            if (lPos) {
                const halo = document.createElement("div")
                halo.className = "pc-vfx-kw-holy"
                halo.style.left = `${lPos.x}px`
                halo.style.top = `${lPos.y}px`
                layers.overlay.appendChild(halo)
                window.setTimeout(() => halo.remove(), 920)

                const pop = document.createElement("div")
                pop.className = "pc-vfx-life-heal-pop"
                pop.style.left = `${lPos.x}px`
                pop.style.top = `${lPos.y}px`
                pop.textContent = tr`+1 聖命`
                layers.overlay.appendChild(pop)
                window.setTimeout(() => pop.remove(), 1100)
            }
            break
        }
        case "assault": {
            // 【強襲】：コストで疲労させたネクサスから、回復したスピリットへ紅金のエネルギービーム＆光粒が移る演出
            const spiritZone = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
            const nexusZone = document.getElementById(actorIsMine ? "my-nexuses" : "opp-nexuses")
            const dest = cardPos ?? (spiritZone ? centerInBoard(spiritZone) : null)
            const nexusEl =
                (originInstanceId ? cardElementById(originInstanceId) : null) ??
                nexusZone?.querySelector<HTMLElement>(".card.rested") ??
                nexusZone?.querySelector<HTMLElement>(".card") ??
                nexusZone
            const origin = nexusEl ? centerInBoard(nexusEl) : null

            if (origin && dest) {
                // 1. ネクサス側のエネルギー放出リング
                const srcPulse = document.createElement("div")
                srcPulse.className = "pc-vfx-kyoshu-source"
                srcPulse.style.left = `${origin.x}px`
                srcPulse.style.top = `${origin.y}px`
                layers.overlay.appendChild(srcPulse)
                window.setTimeout(() => srcPulse.remove(), 680)

                // 2. ネクサス → スピリットへの2重エネルギービーム（紅炎オーラ＋白金コア）
                drawKyoshuEnergyBeam(layers.svg, origin.x, origin.y, dest.x, dest.y)

                // ビームに沿って駆け上がる高輝度エネルギー光球（スマホは2粒に減らす）
                for (let i = 0; i < (mobile.matches ? 2 : 4); i++) {
                    const orb = document.createElement("div")
                    orb.className = "pc-vfx-kyoshu-orb"
                    orb.style.setProperty("--sx", `${origin.x}px`)
                    orb.style.setProperty("--sy", `${origin.y}px`)
                    orb.style.setProperty("--ex", `${dest.x}px`)
                    orb.style.setProperty("--ey", `${dest.y}px`)
                    orb.style.animationDelay = `${i * 55}ms`
                    layers.overlay.appendChild(orb)
                    window.setTimeout(() => orb.remove(), 680 + i * 55)
                }
            }

            // 4. スピリット着弾＆回復バースト＋二重回復リング
            if (dest) {
                const burst = document.createElement("div")
                burst.className = "pc-vfx-kyoshu-burst"
                burst.style.left = `${dest.x}px`
                burst.style.top = `${dest.y}px`
                layers.overlay.appendChild(burst)
                window.setTimeout(() => burst.remove(), 920)

                const ring = document.createElement("div")
                ring.className = "pc-vfx-kw-assault"
                ring.style.left = `${dest.x}px`
                ring.style.top = `${dest.y}px`
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 860)
            }
            break
        }
        case "shield": {
            // 【装甲】【重装甲】【氷壁】【迷彩】：白銀の六角防壁プレート
            const target = cardPos ?? (() => {
                const area = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
                return area ? centerInBoard(area) : null
            })()
            if (target) {
                const shield = document.createElement("div")
                shield.className = "pc-vfx-kw-shield"
                shield.style.left = `${target.x}px`
                shield.style.top = `${target.y}px`
                shield.style.setProperty("--vfx-kw-color", spec.color)
                layers.overlay.appendChild(shield)
                window.setTimeout(() => shield.remove(), 820)
            }
            break
        }
        case "soul": {
            if (kw === "fushi") {
                // 【不死】：自分のトラッシュから紫の霊火＆カード残像が這い上がって蘇生する演出
                const trashEl = document.getElementById(actorIsMine ? "mat-trash-self" : "mat-trash-opp")
                const fieldEl = document.getElementById(actorIsMine ? "my-spirits" : "opp-spirits")
                const tPos = trashEl ? centerInBoard(trashEl) : null
                const dest = cardPos ?? (fieldEl ? centerInBoard(fieldEl) : null)

                if (trashEl) {
                    trashEl.classList.remove("vfx-trash-revive")
                    void trashEl.offsetWidth
                    trashEl.classList.add("vfx-trash-revive")
                    window.setTimeout(() => trashEl.classList.remove("vfx-trash-revive"), 860)
                }
                if (tPos) {
                    // トラッシュから立ち昇る紫の霊火（5発）
                    for (let i = 0; i < 5; i++) {
                        const wisp = document.createElement("div")
                        wisp.className = "pc-vfx-fushi-wisp"
                        wisp.style.left = `${tPos.x + (i - 2) * 18}px`
                        wisp.style.top = `${tPos.y}px`
                        wisp.style.animationDelay = `${i * 55}ms`
                        layers.overlay.appendChild(wisp)
                        window.setTimeout(() => wisp.remove(), 860)
                    }
                }
                if (tPos && dest) {
                    drawCurvedReturnArc(layers.svg, tPos.x, tPos.y, dest.x, dest.y, "#B366F0", "bounce")
                    const phantom = document.createElement("div")
                    phantom.className = "pc-vfx-fushi-phantom"
                    phantom.style.setProperty("--sx", `${tPos.x}px`)
                    phantom.style.setProperty("--sy", `${tPos.y}px`)
                    phantom.style.setProperty("--ex", `${dest.x}px`)
                    phantom.style.setProperty("--ey", `${dest.y}px`)
                    layers.overlay.appendChild(phantom)
                    window.setTimeout(() => phantom.remove(), 820)
                }
                if (dest) {
                    const seal = document.createElement("div")
                    seal.className = "pc-vfx-fushi-seal"
                    seal.style.left = `${dest.x}px`
                    seal.style.top = `${dest.y}px`
                    layers.overlay.appendChild(seal)
                    window.setTimeout(() => seal.remove(), 960)
                }
                break
            }
            if (cardPos) {
                const ring = document.createElement("div")
                ring.className = "pc-vfx-ring ace"
                ring.style.left = `${cardPos.x}px`
                ring.style.top = `${cardPos.y}px`
                ring.style.setProperty("--vfx-color", spec.color)
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 800)
            }
            break
        }
        case "radiance":
        case "chain": {
            if (cardPos) {
                const ring = document.createElement("div")
                ring.className = "pc-vfx-ring ace"
                ring.style.left = `${cardPos.x}px`
                ring.style.top = `${cardPos.y}px`
                ring.style.setProperty("--vfx-color", spec.color)
                layers.overlay.appendChild(ring)
                window.setTimeout(() => ring.remove(), 800)
            }
            break
        }
    }

    if (mode === "minimal") return

    // 3. キーワード専用スタンプ帯（アタック帯と重ならないよう上下に分離配置）
    layers.overlay.querySelector(".pc-vfx-kw-banner")?.remove()
    if (activeKeywordBannerTimer.current !== null) {
        window.clearTimeout(activeKeywordBannerTimer.current)
        activeKeywordBannerTimer.current = null
    }

    const banner = document.createElement("div")
    banner.className = `pc-vfx-kw-banner style-${spec.style}`
    banner.style.setProperty("--vfx-kw-color", spec.color)

    // 見出しに「【暴風：2】」のような数値がある場合はそのまま見せる
    const exactMatch = explicitHeading?.match(new RegExp(`【${spec.label}(?:[：:][^】]+)?】`))
    const badgeText = exactMatch ? exactMatch[0].replace(spec.label, trText(spec.label)) : `【${trText(spec.label)}】`

    const badge = document.createElement("span")
    badge.className = "pc-vfx-kw-badge"
    badge.textContent = badgeText

    const caption = document.createElement("span")
    caption.className = "pc-vfx-kw-caption"
    caption.textContent = trText(spec.caption)

    const src = document.createElement("span")
    src.className = "pc-vfx-kw-source"
    src.textContent = sourceName

    banner.append(badge, caption, src)
    layers.overlay.appendChild(banner)

    activeKeywordBannerTimer.current = window.setTimeout(() => {
        banner.remove()
        activeKeywordBannerTimer.current = null
    }, 1250)
}

// ---------------------------------------------------------------------------
