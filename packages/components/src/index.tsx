/* MIT License, Copyright (c) 2025-2026 BCDB Inc. See LICENSE.md. Security contact: clemens@bitcoincomputer.io or https://github.com/bitcoin-computer/monorepo/security. This software is not an offer of securities. */

export { SnackBar, Toast, ToastHost } from './SnackBar'
export { InlineAlert, FieldError } from './InlineAlert'
export type { AlertVariant } from './InlineAlert'
export type { ToastOptions, ToastVariant, ToastItem } from './toastTypes'
export { Auth } from './Auth'
export {
  Modal,
  getModal,
  showModal,
  hideModal,
  toggleModal,
  ShowModalButton,
  HideModalButton,
  ToggleModalButton,
  ModalComponent,
} from './Modal'
export { Gallery, GalleryWithPagination, queryFromSearchParams } from './Gallery'
export { ObjectCard, ObjectCardSkeleton } from './ObjectCard'
export { limitConcurrency } from './common/limitConcurrency'
export { SmartObject } from './SmartObject'
export { RenderEmbed } from './user-content/RenderEmbed'
export { UserContentFrame } from './user-content/UserContentFrame'
export { useSandboxChannel } from './user-content/channel'
export {
  USER_CONTENT_SANDBOX,
  liveUserContentOrigin,
  plainClassResult,
  plainData,
  classExpression,
  readUserContentOrigin,
  renderSourceOf,
  isOpaqueSandboxEvent,
} from './user-content/sandbox'
export {
  Transaction,
  TransactionComponent,
  ObjectLinks,
  transitionComponent,
  TransitionUnavailable,
} from './Transaction'
export { DecodeTransactionComponent } from './DecodeTransaction'
export { Error404 } from './Error404'
export { UtilsContext, UtilsProvider, useUtilsComponents } from './UtilsContext'
export type { ToastApi } from './UtilsContext'
export { ComputerContext } from './ComputerContext'
export { FunctionResultModalContent } from './common/SmartCallExecutionResult'
export { Drawer, DrawerComponent, ShowDrawer } from './Drawer'
export { Wallet } from './Wallet'
export { Card } from './Card'
export { TypeSelectionDropdown } from './common/TypeSelectionDropdown'
export * from './common/utils'
export {
  getSpendableUtxosTotalSatoshis,
  signAndBroadcastSpendUtxos,
  isValidAddressForComputer,
} from './common/spendUtxos'
export type { SignAndBroadcastSpendUtxosOptions } from './common/spendUtxos'
export {
  MinerFeeProvider,
  MinerFeeField,
  useApplyMinerFee,
  useMinerFeeReady,
  estimateMinerFee,
  MINER_FEE_REQUIRED,
} from './common/minerFee'
export { PrimaryActionButton, SecondaryActionButton } from './ActionButtons'
export {
  PROVIDER_CHANNEL,
  DRAWER_PATH,
  DECLINED,
  CLOSED,
  parseRequest,
  parentOrigins,
  originAllowed,
  indexesForAddress,
} from './provider/protocol'
export type {
  EffectView,
  EncodeBuild,
  SignPsbtParams,
  AddressResult,
  SignPsbtResult,
  ProviderMethod,
  ProviderRequest,
  ProviderResponse,
} from './provider/protocol'
export { WalletClient } from './provider/client'
export { PreSignView, formatEffect, plainJson } from './provider/PreSignView'
export type { PreSignEffect } from './provider/PreSignView'
export {
  WalletSessionProvider,
  useWalletSession,
  useWalletConnected,
} from './provider/WalletSession'
export type { WalletSessionValue } from './provider/WalletSession'
export { readAppConfig, configFromEnv, publicAppConfigScript, APP_CONFIG_KEYS } from './provider/app-config'
export type { AppConfig } from './provider/app-config'
export { txHexToPsbt, finalizePsbt, sameUnsignedTransaction, psbtCoversUnfunded, initPsbtEcc } from './provider/psbt'
export { txIdFromBroadcastBody, broadcastTx } from './provider/broadcast'
export {
  watchOnlyComputer,
  computerForSession,
  canSignLocally,
  watchAddress,
  WATCH_PUBLIC_KEY,
} from './provider/computer'
export { AppProviders } from './provider/AppProviders'
