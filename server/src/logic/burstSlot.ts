// バーストエリアを空にする唯一の入口と、セット中の札の退避（手札・オープンしたカードのバーストをその場で発動する間）。
// 発動中のバーストはバーストエリアにある前提で後始末するので、既にセットしている札があるときは脇（burstAside）へよけ、
// 発動中の札がエリアを離れた時点で戻す。よけずに上書きすると、セットしていた札がどこにも無くなる（CPU 同士の対戦で発見。
// SD56-002・BS25-006・BS47-XX01 など）。セット中の札が残るのは【Uハンド】と同じ（CONFIRMED_RULES の Q896〜Q902）
import type { PlayerState } from "../type"

export function vacateBurst(player: PlayerState): void {
    const back = player.burstAside?.pop()
    if (player.burstAside?.length === 0) delete player.burstAside
    player.burst = back?.cardId ?? null
    player.burstSet = back !== undefined
    if (back?.revealed) player.burstRevealedCardId = back.cardId
    else delete player.burstRevealedCardId
}

// 手札・オープンしたカードのバーストを発動中の札としてエリアに置く。セット中の札があればよける
export function occupyBurstForActivation(player: PlayerState, cardId: string): void {
    if (player.burst !== null) {
        const revealed = player.burstRevealedCardId === player.burst
        ;(player.burstAside ??= []).push({ cardId: player.burst, ...(revealed ? { revealed: true as const } : {}) })
    }
    player.burst = cardId
    player.burstSet = true
    delete player.burstRevealedCardId
}
