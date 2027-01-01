// 情報欄・バースト欄・バトル欄の表示
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { cardName, lang, tr } from "../../../shared/i18n"
import { coreIcon } from "./coreIcon"
import { deferredBurstCardId, deferredStatOffset } from "./deferredStats"
import { renderMat } from "./mat"
import { attachCardArt, preserveImages } from "../cardArt"
import { markMillCount, refreshMillTexts } from "./millCount"
import { paySourceSplitOf } from "./paying"
import { reservePayableNow } from "./payStages"
import { hasUsableTrashAccel, hasUsableTrashKourin, hasUsableTrashMagic } from "../../../shared/rules/handUsage"
import type { CardInstance, GameView, PlayerId } from "../../../server/src/type"
import {
    attackingIds, battleSides,
    battlers,
    boardResistanceAgainst,
    burstZoneChoiceId,
    canAwakenFromReserve,
    coreZoneChoiceId,
    currentLevel,
    effectiveBp,
    findCombatant,
    flashSetBurstDenial,
    hasGlobalConstraint,
    instColors,
    instCostCantAct,
    instSingleCoreCantAct,
    spiritHasKeyword,
    timedContentsOn,
    timedFlashLocked,
} from "../../../shared/rules"
import {
    blockExhaustSpiritRequired,
    blockFieldCoreTollCount,
    blockHeavyExhaustRequired,
    blockSpiritCoreRequired,
    blockSpiritCoreMoveRequired,
    blockPayCost,
    blockReserveToTrashCount,
    canBlock,
    designatedBlockerIds,
    mustBlockDuty,
} from "../../../shared/block"
import { master, UiState, $ } from "../renderer"
import { isSpectating, sideWord, spectateBattleText, spectatorsBadge } from "./spectate"

// BS31-004-1 で指定され、いまブロックできる防御側の個体 ID 列（宣言済みの個体は除く）。
// shared/block.ts の designatedBlockerIds をサーバー（RuleValidator.designatedBlockers）と共有する
export function activeDesignatedBlockerIds(view: GameView, defenderPid: PlayerId): string[] {
    if (!view.battle) return []
    const { attackerPid, defenderPid: battleDefenderPid } = battleSides(view)
    if (defenderPid !== battleDefenderPid) return []
    return designatedBlockerIds(view, defenderPid, attackerPid)
}

// 【激突】や強制ブロック効果により、防御側が「ライフで受ける」を選べない理由を返す（受けられるなら null）。
// 判定はすべて shared/rules.ts / shared/block.ts の共有関数を使う（RuleValidator.validateTakeLife と同じ前提）。
export function blockObligationReason(view: GameView, defenderPid: PlayerId): string | null {
    if (!view.battle) return null
    const { attackerPid, defenderPid: battleDefenderPid } = battleSides(view)
    if (defenderPid !== battleDefenderPid) return null
    if (view.battle.blockerInstanceId) return null
    if ((view.battle.pendingBlockerIds ?? []).length > 0) {
        return tr`複数体ブロック宣言の途中です（残りのブロッカーを選んでください）`
    }
    if (activeDesignatedBlockerIds(view, defenderPid).length > 0) {
        return tr`指定されたカードでブロックしてください`
    }
    // 2体同時アタックは、どちらか一方にでもブロックの義務があればライフで受けられない（サーバーの blockDuty と同じ）
    for (const id of attackingIds(view)) {
        const attacker = findCombatant(view.players[attackerPid], id)
        const reason = attacker ? obligationAgainst(view, defenderPid, attackerPid, attacker) : null
        if (reason !== null) return reason
    }
    return null
}

function obligationAgainst(view: GameView, defenderPid: PlayerId, attackerPid: PlayerId, attacker: CardInstance): string | null {

    // ブロックにコスト支払い・追加疲労が必要な場合は任意扱い（強制ブロックは掛からない）
    if (
        blockPayCost(view, attackerPid, attacker) > 0 ||
        blockFieldCoreTollCount(view, attacker) > 0 ||
        blockReserveToTrashCount(view, attackerPid, attacker) > 0 ||
        blockExhaustSpiritRequired(view, attackerPid, attacker) ||
        blockHeavyExhaustRequired(view, attacker) ||
        blockSpiritCoreRequired(view, attackerPid, attacker) ||
        blockSpiritCoreMoveRequired(view, attacker)
    ) {
        return null
    }

    const canLegallyBlock = (sp: CardInstance, forcedBy?: { pid: PlayerId; inst: CardInstance }): boolean => {
        if (currentLevel(sp).level < 1) return false
        if (instSingleCoreCantAct(view, defenderPid, sp)) return false
        if (instCostCantAct(view, sp)) return false
        if (canBlock(view, defenderPid, sp, attackerPid, attacker) !== null) return false
        if (forcedBy) {
            const srcCard = master(forcedBy.inst.cardId)
            if (
                boardResistanceAgainst(view, defenderPid, sp, {
                    op: "other",
                    scope: "area",
                    actorPid: forcedBy.pid,
                    sourceType: srcCard.type,
                    sourceColors: instColors(forcedBy.inst),
                }) !== null
            ) {
                return false
            }
        }
        return true
    }

    const defSpirits = view.players[defenderPid].field.spirits
    const defBattlers = battlers(view.players[defenderPid])

    // 1. 【激突】（アルティメットは義務を負わないので spirits のみ）
    if (
        spiritHasKeyword(view, attackerPid, attacker, "clash") &&
        defSpirits.some((sp) => canLegallyBlock(sp, { pid: attackerPid, inst: attacker }))
    ) {
        return tr`【激突】により可能なら必ずブロックが必要です`
    }

    // 2. 個別指定の強制ブロック（期間つき mustBlock）と常在の mustBlock（BSC26-041。ほかの回復スピリットでブロックは可）
    const duty = mustBlockDuty(view, defenderPid)
    if (duty.designatedIds.length > 0) {
        return tr`相手の効果により、指定されたスピリットでブロックが必要です`
    }
    if (duty.anyBlockIds.length > 0) {
        return tr`可能なら必ずブロックが必要です`
    }

    // 3. アタッカー側の期間効果による強制ブロック（timedContentsOn の mustBlock）
    const hasEffectMustBlock = timedContentsOn(view, attacker).some((c) => c.type === "mustBlock")
    if (hasEffectMustBlock && defSpirits.some((sp) => canLegallyBlock(sp, { pid: attackerPid, inst: attacker }))) {
        return tr`相手の効果により、可能なら必ずブロックが必要です`
    }

    return null
}

// [ソウルコア]の所在を info パネルの「魂: …」項目用の文字列にする（docs/design/SOULCORE.md 案A-outside。
// コア数値には含まれないため、リザーブ/トラッシュの数値と別に所在だけで示す。2026-10-06 ユーザー確認）
export function soulCoreWhereText(view: GameView, pid: PlayerId): string | null {
    const soul = view.players[pid].soulCore
    if (!soul) return null
    if (soul.zone === "reserve") return tr`リザーブ`
    if (soul.zone === "trash") return tr`トラッシュ`
    if (soul.zone === "removed") return tr`除外`
    if (soul.zone === "life") return tr`ライフ`
    const p = view.players[pid]
    const inst = [...battlers(p), ...nexusInstances(p)].find((s) => s.instanceId === soul.instanceId)
    return inst ? cardName(master(inst.cardId)) : tr`フィールド`
}

export function renderInfo(
    id: string,
    view: GameView,
    ui: UiState,
    pid: PlayerId,
    isSelf: boolean,
    lifeDamaged: boolean,
): void {
    const p = view.players[pid]
    const el = $(id)
    const next = document.createElement("div")
    // 覚醒モード中にリザーブからコアを移せるか（ディノゾールLv2の効果）
    const awakenInstForHighlight = ui.awakenTarget !== null
        ? battlers(view.players[view.you]).find((s) => s.instanceId === ui.awakenTarget)
        : undefined
    const reserveHighlight = isSelf
        && ui.awakenTarget !== null
        && canAwakenFromReserve(view, view.you, awakenInstForHighlight)
        && p.reserve >= 1
    // 効果解決の選択待ちで、このプレイヤーのリザーブ／トラッシュのコアが候補になっているか（取り先を1個ずつ選ぶ removeCores）
    const myChoiceCandidates = view.pendingChoice?.pid === view.you ? (view.pendingChoice.candidates ?? []) : []
    const zoneChoice = (zone: "reserve" | "trash"): string | undefined =>
        myChoiceCandidates.includes(coreZoneChoiceId(zone, pid)) ? coreZoneChoiceId(zone, pid) : undefined
    // 演出キュー待ちのライフ・デッキ・手札・バースト・トラッシュの変化がある間は変化前の値で出す（#1114・#1500）
    const displayLife = p.life + deferredStatOffset(pid, "life")
    const displayDeck = p.deckCount + deferredStatOffset(pid, "deck")
    const displayHand = Math.max(0, p.handCount - deferredStatOffset(pid, "hand"))
    const displayTrash = Math.max(0, p.trashCards.length - deferredStatOffset(pid, "trash"))
    const displayBurstSet = p.burstSet || deferredStatOffset(pid, "burst") > 0
    // ライフダメージのGameEventがあれば演出用クラスを付与（一過性のアニメーションなので毎描画で再生されるだけでよい）
    const items: [string, string][] = [
        // 名前だけ出す。「あなた:」「相手:」は場の位置と枠の色で分かる（2026-11-25 ユーザー指摘）
        ["player-name", p.name],
        // 「⏵ターン中」は出さない。上の行の「ターンN（あなた／相手）」と場の枠の色で分かり、同じことの二重だった（2026-11-25 ユーザー指摘で PC も外した）
        ["life" + (lifeDamaged ? " life-changed" : ""), `❤ ${displayLife}`],
        // ソウルコアはコア数値に含まれない（docs/design/SOULCORE.md 案A-outside）。
        // 案B-inside: 数値には最初から[ソウルコア]が含まれる（2026-10-06 ユーザー確定）。所在は別項目で特定する
        ["reserve", tr`リザーブ ${p.reserve}`],
        ["trash-cores", tr`トラッシュコア ${p.trashCores}`],
        ...((soulCoreWhereText(view, pid)
            ? [["soul-core", `${soulCoreWhereText(view, pid)}`]]
            : []) as [string, string][]),
        // デッキの横に置かれたコア（BS12-078 カシオペアシール）。置かれているときだけ出す
        ...((p.deckSideCores > 0 ? [["", tr`デッキ横のコア ${p.deckSideCores}`]] : []) as [string, string][]),
        // セットしているかはバーストの枠（裏面）で分かるので文字にしない（2026-11-24 ユーザー）。
        // ターン1回の制限を使ったことは枠からは分からないので、自分側だけ残す
        ...((isSelf && p.burstSet && p.burstSetThisTurn
            ? [["burst-status", tr`バーストはこのターンセット済み`]]
            : []) as [string, string][]),
        ["deck-n", tr`デッキ ${displayDeck}枚`],
        ["hand-count", isSelf || isSpectating() ? tr`手札 ${displayHand}枚` : tr`相手手札 ${displayHand}枚`],
        ["trash-n", tr`トラッシュ ${displayTrash}枚`],
        // 除外ゾーン（公開情報）。あるときだけ枚数を出し、中身はトラッシュパネルの除外タブで見る（#1717）
        ...((p.excludedCards.length > 0 ? [["excluded-n", tr`除外 ${p.excludedCards.length}枚`]] : []) as [string, string][]),
    ]

    const peekedBurst = view.players[view.you].peekedOpponentBurstCardId
    if (!isSelf && displayBurstSet && peekedBurst !== undefined) items.push(["", tr`(バースト: ${cardName(master(peekedBurst))})`])
    if (!isSelf && view.players[view.you].peekedOpponentDeckTopCardId !== undefined) items.push(["", tr`(デッキの上: ${cardName(master(view.players[view.you].peekedOpponentDeckTopCardId!))})`])
    // デッキの中の表向きカードは最上段だけでなく全部、位置（上から何枚目か）と一緒に出す（#1717）
    if (p.deckFaceUpCards !== undefined && p.deckFaceUpCards.length > 0) {
        const faceUp = [...p.deckFaceUpCards].sort((a, b) => a.index - b.index)
        items.push(["", tr`(表向き: ${faceUp.map((f) => tr`${f.index + 1}枚目 ${cardName(master(f.cardId))}`).join(" / ")})`])
    } else if (p.deckTopFaceUpCardId !== undefined) {
        items.push(["", tr`(表向き: ${cardName(master(p.deckTopFaceUpCardId))})`])
    }
    if (!isSelf && view.players[view.you].peekedOpponentCardIds?.length) {
        const peeked = view.players[view.you].peekedOpponentCardIds!.map((cid) => cardName(master(cid))).join(" / ")
        items.push(["", tr`(判明: ${peeked})`])
    }
    for (const [cls, text] of items) {
        const span = document.createElement("span")
        if (cls) span.className = cls
        const isReserve = cls.includes("reserve")
        // 覚醒モードでリザーブをコアの移動元にできるカード（ディノゾールLv2）のため、
        // 自分のリザーブ表示をクリック対象として識別できるようにする
        if (isSelf && isReserve) {
            span.dataset.reserve = "self"
            if (reserveHighlight) span.classList.add("targetable", "clickable")
            if (ui.paying !== null && ui.paying.step !== undefined) {
                const taken = paySourceSplitOf(ui.paying, "reserve").normal
                if (reservePayableNow(view, ui.paying)) span.classList.add("targetable", "clickable")
                if (taken > 0) {
                    span.classList.add("pay-source-active")
                    const badge = document.createElement("span")
                    badge.className = "pay-take-badge"
                    badge.textContent = `−${taken}`
                    span.appendChild(badge)
                }
            }
        }
        // リザーブ／トラッシュのコアは、選択待ちの候補になっているときだけクリック対象にする
        const choiceId = isReserve ? zoneChoice("reserve") : cls === "trash-cores" ? zoneChoice("trash") : undefined
        if (choiceId !== undefined) {
            span.dataset.corezone = choiceId
            span.classList.add("targetable", "clickable")
        }
        // 所在項目はソウルコア画像で示す（2026-10-06 ユーザー要望）
        if (cls === "soul-core") {
            span.innerHTML = `<img src="/imgs/soulcore.png" class="soul-core-inline" alt="${tr`[ソウルコア]`}"> <span class="soul-word">${tr`ソウルコア`} </span>${text}`
        } else {
            if (isReserve || cls === "trash-cores") span.appendChild(coreIcon())
            span.append(text)
            // §8.4：ライフ・リザーブ・トラッシュの合計の横にソウルコアの画像の印を添える（相手も同じ）
            const isLife = cls === "life" || cls.startsWith("life ")
            if ((isLife && p.soulCore?.zone === "life") || (isReserve && p.soulCore?.zone === "reserve") || (cls === "trash-cores" && p.soulCore?.zone === "trash")) {
                span.append(Object.assign(document.createElement("img"), { src: "/imgs/soulcore.png", className: "soul-core-inline", alt: tr`[ソウルコア]` }))
            }
        }
        if (cls === "deck-n") markMillCount(span, "deck", pid, displayDeck, `${tr`デッキ`} `, lang() === "en" ? "" : "枚")
        if (cls === "trash-n") {
            markMillCount(span, "trash", pid, displayTrash, `${tr`トラッシュ`} `, lang() === "en" ? "" : "枚")
            if (isSelf && !view.spectating && ((view.trashSummonable?.length ?? 0) > 0 || (view.trashDeployable?.length ?? 0) > 0 || hasUsableTrashAccel(view, pid) || hasUsableTrashKourin(view, pid) || hasUsableTrashMagic(view, pid))) span.classList.add("usable")
        }
        next.appendChild(span)
    }
    // ソウルコア等の <img> は旧要素を使い回す（作り直すとちらつく。#1592）
    preserveImages(el, next)
    const spectators = isSelf ? null : spectatorsBadge()
    if (spectators) next.append(spectators)
    el.replaceChildren(...next.childNodes)
    renderMat(view, ui, pid, isSelf)
    refreshMillTexts()
}

// 発動したバーストを表向きにめくって見せる演出（宣言から適用・トラッシュまで1回の操作で済むと、画面に表向きの状態が届かないため）
const burstFlash = new Map<PlayerId, { cardId: string; until: number; flipped?: true }>()
const lastBurstArgs = new Map<string, [GameView, PlayerId, boolean]>()
export function flashBurstReveal(pid: PlayerId, cardId: string): void {
    burstFlash.set(pid, { cardId, until: Date.now() + 2500 })
    setTimeout(() => {
        const f = burstFlash.get(pid)
        if (f && Date.now() >= f.until) burstFlash.delete(pid)
        for (const [id, args] of lastBurstArgs) if (args[1] === pid) renderBurst(id, ...args)
    }, 2600)
}

// カウント表示（TENSEI.md §7）。バースト欄のすぐ上に出し、増えたときは一度光らせる。
// カウントが0で両面カードもまだ場に出ていない間は出さない
const countState = {
    gameId: "",
    counts: { p1: 0, p2: 0 } as Record<PlayerId, number>,
    flashUntil: { p1: 0, p2: 0 } as Record<PlayerId, number>,
}

function hasDoubleFacedOnField(p: GameView["players"][PlayerId]): boolean {
    const all = [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p), ...p.field.combinedBraves]
    return all.some((inst) => {
        const c = master(inst.cardId)
        return c.face === "front" || c.face === "back"
    })
}

function buildCountBadge(view: GameView, pid: PlayerId): HTMLElement | null {
    if (countState.gameId !== view.gameId) {
        countState.gameId = view.gameId
        countState.counts.p1 = view.players.p1.count
        countState.counts.p2 = view.players.p2.count
        countState.flashUntil.p1 = 0
        countState.flashUntil.p2 = 0
    }
    const player = view.players[pid]
    const rawCount = player.count
    const count = Math.max(0, rawCount - deferredStatOffset(pid, "count"))
    if (count > countState.counts[pid]) {
        countState.flashUntil[pid] = Date.now() + 900
    }
    countState.counts[pid] = count
    if (rawCount <= 0 && !hasDoubleFacedOnField(player)) return null

    const badge = document.createElement("div")
    badge.className = "tensei-count-badge"
    badge.dataset.count = String(count)
    if (Date.now() < countState.flashUntil[pid]) badge.classList.add("is-count-up")
    const label = tr`カウント`
    badge.title = `${label} ${count}`
    badge.setAttribute("aria-label", `${label} ${count}`)

    const longLabel = document.createElement("span")
    longLabel.className = "count-label"
    longLabel.textContent = label
    const shortLabel = document.createElement("span")
    shortLabel.className = "count-short"
    shortLabel.textContent = "C"
    const num = document.createElement("span")
    num.className = "count-num"
    num.textContent = String(count)
    badge.append(longLabel, shortLabel, num)
    return badge
}

// バーストエリア（docs/design/BURST.md）。セットされているか否かは公開情報（burstSet）だが、
// 中身のcardIdは自分にしか来ない（相手側は view.players[相手].burst が常にnull。発動を宣言したものと、
// 相手の効果で表向きにし続けられているもの（BSC30-012）だけ burstRevealed で公開される）。
// ⚠️ 伏せた相手側の分岐では cardId・カード名を一切 DOM に入れないこと
export function renderBurst(id: string, view: GameView, pid: PlayerId, isMine: boolean): void {
    const player = view.players[pid]
    const zone = $(id)
    lastBurstArgs.set(id, [view, pid, isMine])
    const countBadge = buildCountBadge(view, pid)
    const setChildren = (slotEl: HTMLElement): void => {
        if (countBadge) zone.replaceChildren(countBadge, slotEl)
        else zone.replaceChildren(slotEl)
    }

    const flash = burstFlash.get(pid)
    const flashing = !!flash && Date.now() < flash.until
    const faceUp = flashing ? flash.cardId : player.burstRevealed && player.burst ? player.burst : null
    if (faceUp) {
        const m = master(faceUp)
        const el = document.createElement("div")
        el.className = "burst-slot card burst-revealed"
        // めくる動きは最初の1回だけ（表示中に盤面が更新されるたびに描き直すので、毎回付けるとめくり直して見える）
        if (flashing && !flash.flipped) {
            el.classList.add("burst-flip")
            flash.flipped = true
        }
        el.dataset.cardId = faceUp
        // 表向きであること（自分の分は相手にも見えていること）を title で示す
        el.title = isMine ? tr`表向きのバースト（相手にも見えています）` : tr`表向きのバースト`
        el.setAttribute("aria-label", el.title)
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        const name = document.createElement("div")
        name.className = "name"
        name.textContent = cardName(m)
        el.appendChild(name)
        attachCardArt(el, faceUp, cardName(m))
        preserveImages(zone, el)
        setChildren(el)
        return
    }

    const displayBurstSet = player.burstSet || deferredStatOffset(pid, "burst") > 0
    if (!displayBurstSet) {
        const empty = document.createElement("div")
        empty.className = "burst-slot burst-empty"
        empty.textContent = tr`バースト`
        setChildren(empty)
        return
    }

    const el = document.createElement("div")
    el.className = "burst-slot"
    el.setAttribute("aria-label", tr`バースト：セット中`)
    const burstChoice = burstZoneChoiceId(pid)
    if (view.pendingChoice?.pid === view.you && (view.pendingChoice.candidates ?? []).includes(burstChoice)) {
        el.dataset.corezone = burstChoice
        el.classList.add("targetable", "clickable")
    }

    const burstCardId = deferredBurstCardId(pid) ?? player.burst
    if (isMine && burstCardId) {
        // 自分のバースト：裏向き（相手には見えない）だが、自分にはカード名を出し、
        // 既存の効果ツールチップ（.card + data-cardId）に乗せてホバーで効果を読めるようにする
        const m = master(burstCardId)
        el.classList.add("card", "burst-mine")
        el.dataset.cardId = burstCardId
        el.style.setProperty("--c-main", `var(--c-${m.colors[0]})`)
        el.style.setProperty("--c-sub", `var(--c-${m.colors[m.colors.length > 1 ? 1 : 0]})`)
        const lock = document.createElement("div")
        lock.className = "burst-hidden-icon"
        lock.textContent = "🔒"
        lock.title = tr`相手には見えません（裏向き）`
        el.appendChild(lock)
        const name = document.createElement("div")
        name.className = "name"
        name.textContent = cardName(m)
        el.appendChild(name)
        // 自分には何をセットしたかを絵で見せる（名前だけの黒い枠では、セットしているのが見えにくかった。2026-11-24 ユーザー指摘）。🔒 は相手には裏向きの印
        attachCardArt(el, burstCardId, cardName(m))
        // セット中バーストをフラッシュで発動できる間だけ「発動する」を出す（flashActivate。G51-4）。
        // 判定はサーバー検証・AI と同じ共有判定。選択待ちの間は押せないので出さない。
        // 相手側の分岐では出さない（中身も使える旨も相手に見せない）
        if (!view.spectating && !view.pendingChoice && flashSetBurstDenial(view, pid) === null) {
            const btn = document.createElement("button")
            btn.type = "button"
            btn.className = "activate-badge burst-flash-activate"
            btn.dataset.activateSetBurst = "1"
            btn.textContent = tr`発動する`
            btn.title = tr`セット中のバーストをフラッシュで発動する`
            el.appendChild(btn)
        }
    } else {
        // 相手のバースト：伏せてあることだけが公開情報。中身は絶対に出さない
        el.classList.add("burst-back")
    }

    preserveImages(zone, el)
    setChildren(el)
}

export function renderBattle(view: GameView): void {
    const el = $("battle-info")
    if (!view.battle) {
        el.classList.add("hidden")
        return
    }
    el.classList.remove("hidden")

    const { attackerPid, defenderPid } = battleSides(view)
    const attacker = findCombatant(view.players[attackerPid], view.battle.attackerInstanceId)
    if (!attacker) {
        el.textContent = tr`バトル解決中…`
        return
    }
    const m = master(attacker.cardId)
    const coAttackers = (view.battle.coAttackerInstanceIds ?? [])
        .map((id) => findCombatant(view.players[attackerPid], id))
        .filter((c): c is NonNullable<typeof c> => c !== undefined)
    const lastCo = coAttackers[coAttackers.length - 1]
    const bp = effectiveBp(view, attackerPid, lastCo && !view.battle.blockerInstanceId ? lastCo : attacker)
    const isDefender = view.you === defenderPid
    const hasPriority = view.priorityPlayer === view.you
    // ブロック宣言済みか（宣言後はフラッシュが再オープンされる）
    const blocked = !!view.battle.blockerInstanceId

    // ブロッカーの名前・BP（ブロック宣言後のみ算出）
    let blockerText = ""
    if (blocked) {
        // 強制ブロック（相手の効果でアタッカー側のスピリットがブロックする）はブロッカーがアタッカーと同じ陣営
        const blockerPid: PlayerId = view.battle.blockerPid ?? defenderPid
        const blocker = findCombatant(view.players[blockerPid], view.battle.blockerInstanceId)
        if (blocker) {
            const bm = master(blocker.cardId)
            const blockerBp = effectiveBp(view, blockerPid, blocker)
            blockerText = tr` ブロッカー: ${cardName(bm)}（BP${blockerBp}）。`
        }
    }

    if (coAttackers.length > 0 && blocked) blockerText += tr`${coAttackers.map((c) => cardName(master(c.cardId))).join("・")}はブロックされていません。`
    // 同時アタックでブロック前は全アタッカーを並べる（下の文は `${atkName}（BP${bp}）` の形なので、最後の1枚を後ろに置く）
    const atkName =
        coAttackers.length > 0 && !blocked && lastCo !== undefined
            ? coAttackers.reduce(
                  (acc, c, i) => tr`${acc}（BP${effectiveBp(view, attackerPid, i === 0 ? attacker : coAttackers[i - 1]!)}）と${cardName(master(c.cardId))}`,
                  cardName(m),
              )
            : cardName(m)
    let message: string
    if (view.spectating) {
        message = spectateBattleText(view, tr`⚔ ${atkName}（BP${bp}）`, blockerText)
    } else if (blocked) {
        // ブロック宣言後の追加フラッシュ
        if (isDefender) {
            if (view.isFlashTiming && hasPriority) {
                message = tr`⚔ ${atkName}（BP${bp}）をブロック宣言中。${blockerText}フラッシュマジックを使うか「パス」してください。`
            } else {
                message = tr`⚔ ${atkName}（BP${bp}）をブロック宣言中。${blockerText}相手の対応を待っています…`
            }
        } else {
            if (view.isFlashTiming && hasPriority) {
                message = tr`⚔ ${atkName}（BP${bp}）はブロックされました。${blockerText}フラッシュマジックを使うか「パス」してください。`
            } else {
                message = tr`⚔ ${atkName}（BP${bp}）はブロックされました。${blockerText}相手の対応を待っています…`
            }
        }
    } else if (isDefender && view.pendingChoice) {
        // ライフで受けたあとのバースト・アタック時の効果などの選択待ちの間は、ブロックの案内を出さない
        // （「ライフで受ける」のボタンは選択待ちの間は出さないので、案内だけ残って食い違っていた。2026-12-02 ユーザー指摘）
        message = view.pendingChoice.pid === view.you
            ? tr`⚔ ${atkName}（BP${bp}）のアタックを処理中。選択してください。`
            : tr`⚔ ${atkName}（BP${bp}）のアタックを処理中。相手の選択を待っています…`
    } else if (isDefender) {
        if (view.isFlashTiming && !hasPriority) {
            message = tr`⚔ ${atkName}（BP${bp}）がアタック中。相手がフラッシュの優先権を持っています…`
        } else if (view.isFlashTiming) {
            message = tr`⚔ ${atkName}（BP${bp}）がアタック！ フラッシュマジックを使うか「パス」してください。`
        } else {
            const obligation = blockObligationReason(view, view.you)
            if (obligation) {
                message = tr`⚔ ${atkName}（BP${bp}）がアタック！ フラッシュ終了。${obligation}。ブロックするスピリットを選んでください。`
            } else {
                message = tr`⚔ ${atkName}（BP${bp}）がアタック！ フラッシュ終了。ブロックするスピリットを選ぶか「ライフで受ける」を押してください。`
            }
        }
    } else {
        if (view.isFlashTiming && hasPriority) {
            message = tr`⚔ ${atkName}（BP${bp}）でアタック中。フラッシュの優先権があります。マジックを使うか「パス」してください。`
        } else {
            message = tr`⚔ ${atkName}（BP${bp}）でアタック中。相手の対応を待っています…`
        }
    }

    // 強制ブロックが予約されている間：フラッシュが閉じれば防御側の宣言なしに自動で宣言される
    const forcedId = view.battle.forcedBlockerInstanceId
    if (forcedId && !blocked) {
        const forced = battlers(view.players[attackerPid]).find((s) => s.instanceId === forcedId)
        if (forced) message += tr` ${cardName(master(forced.cardId))}が疲労し、フラッシュ終了後にこのスピリットがブロックを宣言します（ブロックの選択はありません）。`
    }

    // ディバインチェイン等でフラッシュ封印中の場合、封じられている側の視点で追記
    if (timedFlashLocked(view, view.you, true)) {
        message += tr` ${sideWord(true, tr`あなた`)}はフラッシュ封印中（手札のカードを使用できない）。`
    } else if (timedFlashLocked(view, view.you === "p1" ? "p2" : "p1", true)) {
        message += tr` ${sideWord(false, "")}はフラッシュ封印中（手札のカードを使用できない）。`
    }

    // 何が起きているか（最初の「！」「。」まで）と、何をすればよいかを分けて出す。スマホは後ろを小さくする（長い1文だと何が起きたか分からなかった。2026-11-24 ユーザー）
    const cut = message.search(/[！。!.]/) + 1
    const head = document.createElement("b")
    head.textContent = cut > 0 ? message.slice(0, cut) : message
    const hint = document.createElement("span")
    hint.className = "battle-hint"
    hint.textContent = cut > 0 ? message.slice(cut).trim() : ""
    el.replaceChildren(head, " ", hint)
}
