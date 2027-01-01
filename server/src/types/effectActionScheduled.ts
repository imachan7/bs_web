// あとの時点（ターン終了時・エンドステップ・バトル終了時など）に解決する予約のアクション（effectAction.ts から切り出し）
import type { EffectAction, Runtime } from "./effectAction"

// atBattleEnd の発生源在籍判定（必須）。書き忘れで「バトル終了時に場にいなくても発揮する」不具合を防ぐため、判別共用体で3択のいずれかを強制する
type AtBattleEndActiveCheck =
    | { requireSelfEntryActive: true; selfEntrySource?: Runtime<{ instanceId: string; cardId: string; effectId: string }>; requireGrantActive?: never; grantSource?: never }
    | { requireSelfEntryActive: false; selfEntrySource?: never; requireGrantActive?: never; grantSource?: never }
    | { requireGrantActive: true; withSelf: true; grantSource?: Runtime<{ instanceId: string; effectId: string }>; requireSelfEntryActive?: never; selfEntrySource?: never }

export type ScheduledAction =
    | { type: "atTurnEnd"; action: EffectAction } // このターン終了時に action を解決する（記録はGameState.turnEndActions）。発生源が場を離れていても解決する（公式Q&A Q22394〜Q22396）
    | { type: "atEndStep"; action: EffectAction; withSelf?: true } // このターンのエンドステップに、エンドステップの誘発と同じ列で1回だけ解決する（記録はGameState.turnEndActions・atEndStep の印つき）。atTurnEnd は「エンドステップの誘発の後」なので別物。withSelf:true のときは予約時の self の instanceId を記憶し、場に残っていればその個体を self として解決する（CB06-009 Q13283）
    | ({ type: "atBattleEnd"; action: EffectAction; withSelf?: true; onlyIfBlocked?: true; withLast?: true } & AtBattleEndActiveCheck) // いま進行中のバトルの終了時に1回だけ解決する予約（記録はGameState.battleEndActions。バトル終了時の段で解決する）。ブロッカーの『バトル終了時』の誘発の後、印の破壊と【光芒】の前になる。バトルの外で使われたときは予約しない（BS24-103）。withSelf＝予約した時点の発生源の個体を、解決時の self として運ぶ（BS26-062 の【招雷】発揮）。onlyIfBlocked＝ブロックされたバトルの終了時だけ解決し、ブロックされなかったら破棄する（BS39-X01【炎走破】Q6273・Q6274）。requireGrantActive＝effectGrant の付与元と付与先がバトル終了時も有効（場にありLv・封印等の条件を維持）なときだけ解決する（SD33-X01【走破】Q16801。grantSource は実行時に付与元を結ぶ。withSelf:true が必須）。requireSelfEntryActive:true＝発生源自身のこの効果エントリがバトル終了時も有効（同一カードで場にありLv等の条件を維持）なときだけ解決する（Q8479・Q8304・Q13287・Q13288。selfEntrySource は実行時に発生源を結ぶ）。requireSelfEntryActive:false＝マジック・バースト（Q8147）・対象を見る効果（Q13338・Q14090）など発生源が場に居なくても解決するもの。withLast＝予約した時点で対象になっていた個体（直前の対象の記録）の instanceId の並びを予約に明示して運び、解決時に filter.lastTarget で読めるようにする（CB10-064「このバトル終了時、そのスピリットを破壊する」）
    | { type: "atBattleResolve"; action: EffectAction } // いま進行中のバトルの解決時に1回だけ解決する予約（記録はGameState.battleResolveActions）。BP を比べる前・ブロックされなければライフを減らす前に解決する（Q19168「はい、その通りです。」）。バトル解決を待たずにバトルが終わったときは解決せずに捨てる（BS25-X05）
