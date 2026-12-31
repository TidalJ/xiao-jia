/* ------------------------------------------------------------------ */
/* Barrel re-export for WeChat & face-to-face NPC UI                  */
/* (split cleanly into client/src/ui/wechat/*).                       */
/* ------------------------------------------------------------------ */

export { Avatar, CallButtons, type OpenChat, type PhoneEvent, type PhoneEventHandler } from "./ui/wechat/shared";
export { NpcPanel } from "./ui/wechat/Conversation";
export { WeChatPage } from "./ui/wechat/WeChatPage";
