// 分割されたアクションハンドラを合成する。
// ActionRegistry（全 EffectAction.type を網羅）として型注釈することで、
// **ハンドラの書き漏れがコンパイル時に検出される**（旧 switch の網羅性チェックの代替）
import type { ActionRegistry } from "./types"
import { magicMirrorRepeatHandler, resumeMagicAfterEffectsHandler, resumeMagicEntryHandler } from "../magic/resolve"
import { finishMagicUseHandler } from "../magic/inUse"
import { zeroCounterWindowHandler } from "../zeroCounter"
import { resolveBurstSetSummonHandler } from "../burstSetSummon"
import { endCurrentStepHandler, endCurrentStepTransitionHandler } from "../stepEnd"
import { repeatMagicFlashOptionalInternalHandler, useMagicCardHandler } from "../magic/effectUse"
import { magicFreeUseFromTrashHandler, returnUsedMagicToHandInternalHandler } from "./magicFreeUseTrash"
import { useMagicFromHandHandler } from "./useMagicFromHand"
import { resolveSoulCoreTrashedAfterEffectHandler } from "../summonOnOpponentAction"
import { resolveOwnSoulCoreToReserveHandler } from "../soulCoreReserveSummon"
import { voidKaihouPlacedCoresInternalHandler } from "../kaihouCoreSummon"
import { onHandDiscardedByOpponentEffectInternalHandler } from "../handDiscardedAction"
import { offerHandDiscardSelfToTegamotoHandler, onHandDiscardedOrToTegamotoInternalHandler } from "../handDiscardSelf"
import { onSelfPutToTrashByEffectInternalHandler } from "../zones/putToTrash"
import { onExcludedByDestroyedVanishedInternalHandler } from "../destroyedExcluded"
import { stackFromHandOnOwnKourinInternalHandler } from "../keywords/kourinHandStack"
import { offerDeckBottomToTegamotoHandler } from "../zones/deckBottomToTegamoto"
import { offerTrashToHandSummonHandler } from "../zones/trashToHandSummon"
import { grandwalkerSkillOpenSummonHandler } from "../grandwalkerSkillOpenSummon"
import { discardDeclaredBurstInternalHandler, resumeDeclaredBurstInternalHandler } from "../burstNegate"
import { openedExtraToHandPickHandler } from "../keywords/openedExtraToHand"
import { openedDirectCombineSummonStepHandler } from "../keywords/openedDirectCombineSummon"
import { handSwapWithFieldInternalHandler, swapSelfWithZoneHandler, swapSelfWithZoneInternalHandler, swapWithHandInternalHandler } from "../handSwap"
import { completeHandSwapOnEventHandler, resolveHandSwapOnEventHandler, resolveKansouBeforeReturnHandler, setKeywordTurnLimitHandler } from "../keywords/kansou"
import { applyAttackLifeDamageGuardInternalHandler, applyAttackLifeDamageInternalHandler, chooseCoAttackLifeOrderInternalHandler } from "../battleResolve"
import { freeMagicOnLifeLossUseHandler, handLifeGuardThenPayHandler, lifeGuardPlaceSelfOnFieldHandler, finishLifeLossRevealExcludeHandler } from "../tegamotoLifeGuard"
import { burstThenPayFlashHandler } from "../keywords/burst"
import { applyProvocationUseInternalHandler } from "../magic/cast"
import { attackDeclareRedirectInternalHandler } from "../attackDeclaration"
import { kourinStackFlashInternalHandler } from "../reviveCostHelpers"
import { resolveCoreStepReplaceHandler } from "../coreStepControl"
import { finishHandPaySelfMagicNegateHandler } from "../magic/negate"
import { kourinOriginRedirectSummonInternalHandler } from "../kagemusha"
import { millInterruptHandlers } from "../millInterrupt"
import { attackOwnSideTriggerHandler } from "../attackOwnSide"
import { finishAttackStepStart } from "../PhaseManager"
import { braveSwapNegateDecideHandler } from "./braveSwapNegate"
import { kourinNegateDecideHandler } from "./kourinNegate"
import countActions from "../count"
import turnDrawBonusActions from "../turnDrawBonus"
import flipActions from "../flip"
import tenseiActions from "./tenseiActions"
import flipBraveActions from "../flipBrave"
import flipMagicToSpiritActions from "../flipMagicToSpirit"
import hadouActions from "../hadou"
import rebirthActions from "../rebirth"
import kongenKaikiActions from "../kongenKaiki"
import negateOneSymbol from "./negateOneSymbol"
import { rebirthNexusVanishCommitInternalHandler } from "../nexusVanish"
import battleFlow from "./battleFlow"
import summonResume from "./summonResume"
import consecutiveAttack from "./consecutiveAttack"
import forceAttack from "./forceAttack"
import braveActions from "./braveActions"
import burstActivate from "./burstActivate"
import bounce from "./bounce"
import keepAndReturnRest from "./keepAndReturnRest"
import reduceCoresToTotal from "./reduceCoresToTotal"
import buff from "./buff"
import control from "./control"
import coreGain from "./coreGain"
import cores from "./cores"
import destroy from "./destroy"
import drawDiscard from "./drawDiscard"
import exhaustPrevent from "./exhaustPrevent"
import summonPrelude from "./summonPrelude"
import exhaustRefresh from "./exhaustRefresh"
import swapRested from "./swapRested"
import grant from "./grant"
import life from "./life"
import loseGame from "./loseGame"
import gameRestart from "./gameRestart"
import mill from "./mill"
import pay from "./pay"
import keywordPresent from "./keywordPresent"
import chooseOneCost from "./chooseOneCost"
import peekHand from "./peekHand"
import revealHandGroups from "./revealHandGroups"
import flipDeckTop from "./flipDeckTop"
import repeatBurst from "./repeatBurst"
import combinedAttackRepeat from "./combinedAttackRepeat"
import placeCores from "./placeCores"
import selfDeckSideCore from "./selfDeckSideCore"
import causeMagic from "./causeMagic"
import movedCardTrigger from "./movedCardTrigger"
import voidGainedCores from "./voidGainedCores"
import soulCoreEffects from "./soulCoreEffects"
import swapOpponentTrashLife from "./swapOpponentTrashLife"
import removeCores from "./removeCores"
import revealAction from "./revealAction"
import openBothSummon from "./openBothSummon"
import destroyOwnBrave from "./destroyOwnBrave"
import payUpToCostTiers from "./payUpToCostTiers"
import keepPendingDestroyed from "./keepPendingDestroyed"
import tegamoto from "./tegamoto"
import tensho from "./tensho"
import timedEffect from "./timedEffect"
import atLater from "./atLater"
import trashRecover from "./trashRecover"
import surchargePay from "./surchargePay"
import deckActions from "./deckActions"
import moveCards, { castMoveCardFlashInternalHandler } from "./moveCards"
import designate from "./designate"
import token from "./token"
import faceDownSpirit from "./faceDownSpirit"
import uTrigger from "./uTrigger"
import { settleDerivedHandler } from "../derivedSettle"
import bunshin from "../keywords/bunshin"
import shorai from "../keywords/shorai"
import myUnit from "../keywords/myUnit"
import soulDrive from "../keywords/soulDrive"
import exDrive from "../keywords/exDrive"
import fuuin from "../keywords/fuuin"
import grandwalkerCores, { grandwalkerReviveDecideInternalHandler } from "../grandwalker/cores"
import borrowSummon from "./borrowSummon"
import returnAndSummonByName from "./returnAndSummonByName"
import withChosenSpiritColor from "./withChosenSpiritColor"
import grandwalkerSkill from "../grandwalker/skill"
import tenshin from "../grandwalker/tenshin"
import grandwalkerTenshinUse from "../grandwalker/useTenshin"
import oracle from "../grandwalker/oracle"
import unseal from "../creationStone/unseal"
import keywordResolved from "../keywords/keywordResolved"
import accel from "../keywords/accel"
import accelUse from "../keywords/accelUse"
import revealedAccel from "../keywords/revealedAccel"
import change from "../keywords/change"
import keywordRepeat from "../keywords/keywordRepeat"
import onstage from "../keywords/onstage"
import burstPreEffect from "../burstPreEffect"
import keywordSummonPayRewrite from "../keywords/keywordSummonPayRewrite"
import ikkidachi from "../keywords/ikkidachi"
import tosshin from "../keywords/tosshin"
import godatsu from "../keywords/godatsu"
import invokeFieldMagic from "./invokeFieldMagic"
import designateTegamoto from "./designateTegamoto"
import declare from "./declare"
import fireEffect from "./fireEffect"
import forcedBlock from "./forcedBlock"
import underCards from "./underCards"
import kourinHandlers from "../keywords/kourin"
import beforeOnKourinOpenHandlers from "../keywords/beforeOnKourinOpen"
import kourinAddHandlers from "../keywords/kourinAdd"
import kourinByEffectHandlers from "../keywords/kourinByEffect"
import kourinLeaveSummonHandlers from "../keywords/kourinLeaveSummon"
import kourinOriginMagicHandlers from "../keywords/kourinOriginMagic"
import soutenHandlers from "../keywords/souten"
import fieldMagic from "../zones/fieldMagic"
import extraTurn from "../extraTurn"
import returnAllToDeckBottom from "./returnAllToDeckBottom"
import moveCoresFromSpirit from "./moveCoresFromSpirit"
import gainTegamotoImajinSide from "./gainTegamotoImajinSide"
import gainPlacedSpiritEffects from "./gainPlacedSpiritEffects"
import lifeTollResume from "./lifeTollResume"
import voidCoreEffectRepeat from "../voidCoreEffectRepeat"
import mirrorSteps from "./mirrorSteps"

const ACTION_HANDLERS: ActionRegistry = {
    ...voidCoreEffectRepeat,
    ...lifeTollResume,
    ...battleFlow,
    ...summonResume,
    ...consecutiveAttack,
    ...forceAttack,
    ...braveActions,
    ...burstActivate,
    ...bounce,
    ...keepAndReturnRest,
    ...reduceCoresToTotal,
    ...buff,
    ...control,
    ...coreGain,
    ...cores,
    ...destroy,
    ...drawDiscard,
    ...exhaustPrevent,
    ...summonPrelude,
    ...exhaustRefresh,
    ...swapRested,
    ...grant,
    ...life,
    ...loseGame,
    ...gameRestart,
    settleDerived: settleDerivedHandler,
    resolveBurstSetSummon: resolveBurstSetSummonHandler,
    magicMirrorRepeat: magicMirrorRepeatHandler,
    resumeMagicEntry: resumeMagicEntryHandler,
    resumeMagicAfterEffects: resumeMagicAfterEffectsHandler,
    finishMagicUse: finishMagicUseHandler,
    finishHandPaySelfMagicNegate: finishHandPaySelfMagicNegateHandler,
    zeroCounterWindow: zeroCounterWindowHandler,
    endCurrentStep: endCurrentStepHandler,
    endCurrentStepTransition: endCurrentStepTransitionHandler,
    useMagicCard: useMagicCardHandler,
    repeatMagicFlashOptionalInternal: repeatMagicFlashOptionalInternalHandler,
    magicFreeUseFromTrash: magicFreeUseFromTrashHandler,
    returnUsedMagicToHandInternal: returnUsedMagicToHandInternalHandler,
    useMagicFromHand: useMagicFromHandHandler,
    applyAttackLifeDamageInternal: (ctx, a) => applyAttackLifeDamageInternalHandler(ctx, a),
    applyAttackLifeDamageGuardInternal: (ctx, a) => applyAttackLifeDamageGuardInternalHandler(ctx, a),
    chooseCoAttackLifeOrderInternal: (ctx, a) => chooseCoAttackLifeOrderInternalHandler(ctx, a),
    ...mill,
    ...pay,
    ...chooseOneCost,
    ...peekHand,
    ...revealHandGroups,
    ...flipDeckTop,
    ...repeatBurst,
    ...combinedAttackRepeat,
    ...placeCores,
    ...selfDeckSideCore,
    ...causeMagic,
    ...movedCardTrigger,
    ...voidGainedCores,
    ...soulCoreEffects,
    ...swapOpponentTrashLife,
    ...removeCores,
    ...revealAction,
    ...openBothSummon,
    ...destroyOwnBrave,
    ...payUpToCostTiers,
    ...keepPendingDestroyed,
    ...tegamoto,
    ...tensho,
    ...timedEffect,
    ...atLater,
    ...trashRecover,
    ...surchargePay,
    ...deckActions,
    ...moveCards,
    ...designate,
    ...token,
    ...faceDownSpirit,
    ...uTrigger,
    ...bunshin,
    ...shorai,
    ...myUnit,
    ...soulDrive,
    ...exDrive,
    ...fuuin,
    ...grandwalkerCores,
    ...grandwalkerSkill,
    ...grandwalkerTenshinUse,
    ...tenshin,
    ...oracle,
    ...keywordResolved,
    ...accel,
    ...accelUse,
    ...revealedAccel,
    ...change,
    ...keywordRepeat,
    ...onstage,
    ...burstPreEffect,
    ...keywordSummonPayRewrite,
    ...ikkidachi,
    ...tosshin,
    ...godatsu,
    ...invokeFieldMagic,
    ...designateTegamoto,
    ...declare,
    ...fireEffect,
    ...forcedBlock,
    ...underCards,
    ...kourinHandlers,
    ...beforeOnKourinOpenHandlers,
    ...kourinAddHandlers,
    ...kourinByEffectHandlers,
    ...kourinLeaveSummonHandlers,
    ...kourinOriginMagicHandlers,
    ...soutenHandlers,
    ...fieldMagic,
    ...extraTurn,
    ...returnAllToDeckBottom,
    ...moveCoresFromSpirit,
    ...gainTegamotoImajinSide,
    ...gainPlacedSpiritEffects,
    resolveSoulCoreTrashedAfterEffect: resolveSoulCoreTrashedAfterEffectHandler,
    resolveOwnSoulCoreToReserve: resolveOwnSoulCoreToReserveHandler,
    voidKaihouPlacedCoresInternal: voidKaihouPlacedCoresInternalHandler,
    handSwapWithFieldInternal: handSwapWithFieldInternalHandler,
    swapWithHandInternal: swapWithHandInternalHandler,
    resolveHandSwapOnEvent: resolveHandSwapOnEventHandler,
    resolveKansouBeforeReturn: resolveKansouBeforeReturnHandler,
    completeHandSwapOnEvent: completeHandSwapOnEventHandler,
    setKeywordTurnLimit: setKeywordTurnLimitHandler,
    swapSelfWithZone: swapSelfWithZoneHandler,
    swapSelfWithZoneInternal: swapSelfWithZoneInternalHandler,
    handLifeGuardThenPay: handLifeGuardThenPayHandler,
    freeMagicOnLifeLossUse: freeMagicOnLifeLossUseHandler,
    burstThenPayFlash: burstThenPayFlashHandler,
    applyProvocationUseInternal: applyProvocationUseInternalHandler,
    castMoveCardFlashInternal: castMoveCardFlashInternalHandler,
    kourinStackFlashInternal: kourinStackFlashInternalHandler,
    lifeGuardPlaceSelfOnField: lifeGuardPlaceSelfOnFieldHandler,
    finishLifeLossRevealExcludeInternal: finishLifeLossRevealExcludeHandler,
    resolveCoreStepReplace: resolveCoreStepReplaceHandler,
    kourinOriginRedirectSummonInternal: kourinOriginRedirectSummonInternalHandler,
    onHandDiscardedByOpponentEffectInternal: onHandDiscardedByOpponentEffectInternalHandler,
    onHandDiscardedOrToTegamotoInternal: onHandDiscardedOrToTegamotoInternalHandler,
    offerHandDiscardSelfToTegamoto: offerHandDiscardSelfToTegamotoHandler,
    onSelfPutToTrashByEffectInternal: onSelfPutToTrashByEffectInternalHandler,
    onExcludedByDestroyedVanishedInternal: onExcludedByDestroyedVanishedInternalHandler,
    stackFromHandOnOwnKourinInternal: stackFromHandOnOwnKourinInternalHandler,
    offerDeckBottomToTegamoto: offerDeckBottomToTegamotoHandler,
    offerTrashToHandSummon: offerTrashToHandSummonHandler,
    grandwalkerSkillOpenSummon: grandwalkerSkillOpenSummonHandler,
    discardDeclaredBurstInternal: discardDeclaredBurstInternalHandler,
    resumeDeclaredBurstInternal: resumeDeclaredBurstInternalHandler,
    openedExtraToHandPick: openedExtraToHandPickHandler,
    openedDirectCombineSummonStep: openedDirectCombineSummonStepHandler,
    attackOwnSideTrigger: attackOwnSideTriggerHandler,
    attackStepStartAfterBurst: (ctx) => finishAttackStepStart(ctx.state),
    braveSwapNegateDecide: braveSwapNegateDecideHandler,
    kourinNegateDecide: kourinNegateDecideHandler,
    ...millInterruptHandlers,
    ...mirrorSteps,
    ...keywordPresent,
    ...countActions,
    ...turnDrawBonusActions,
    ...flipActions,
    ...tenseiActions,
    ...flipBraveActions,
    ...flipMagicToSpiritActions,
    ...hadouActions,
    ...rebirthActions,
    ...unseal,
    ...kongenKaikiActions,
    ...negateOneSymbol,
    ...borrowSummon,
    ...returnAndSummonByName,
    ...withChosenSpiritColor,
    grandwalkerReviveDecideInternal: grandwalkerReviveDecideInternalHandler,
    rebirthNexusVanishCommitInternal: rebirthNexusVanishCommitInternalHandler,
    // attackDeclaration → EffectModules → この表、と輪になるので、呼ばれた時に読む
    attackDeclareRedirectInternal: (ctx, action) => attackDeclareRedirectInternalHandler(ctx, action),
}

export default ACTION_HANDLERS
