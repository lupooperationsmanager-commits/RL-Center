import logo from '@branding/logo/RL_center_main_logo.png'
import wallpaper from '@branding/wallpaper/RL_center_corporate_wallpaper_1920x1080.png'
import home from '@branding/apps/home.png'
import squad from '@branding/apps/squad_management.png'
import news from '@branding/apps/social_feed.png'
import chats from '@branding/apps/team_chats.png'
import board from '@branding/apps/board_of_executives.png'
import bank from '@branding/apps/banking.png'
import setup from '@branding/apps/setup.png'
import rlcs from '@branding/league_marks/RLCS_user_supplied_art.png'
import crl from '@branding/league_marks/CRL_user_supplied_art.png'

export const logoUrl = logo
export const wallpaperUrl = wallpaper
export const rlcsMarkUrl = rlcs
export const crlMarkUrl = crl

export const DESKTOP_APPS = [
  { id: 'home', label: 'Home', icon: home },
  { id: 'squad', label: 'Squad Management', icon: squad },
  { id: 'news', label: 'Twitter / News Feed', icon: news },
  { id: 'chats', label: 'Team Chats', icon: chats },
  { id: 'board', label: 'Board of Executives', icon: board },
  { id: 'bank', label: 'Banking', icon: bank },
  { id: 'setup', label: 'Setup', icon: setup },
] as const

export type DesktopAppId = (typeof DESKTOP_APPS)[number]['id']
