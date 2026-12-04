import { getStaticAssetUrl } from './config.js'

const OS_RULES = [
  { re: /ubuntu/i, file: 'os-ubuntu.svg' },
  { re: /debian/i, file: 'os-debian.svg' },
  { re: /alpine/i, file: 'os-alpine.webp' },
  { re: /arch/i, file: 'os-arch.svg' },
  { re: /rocky/i, file: 'os-rocky.svg' },
  { re: /alma/i, file: 'os-alma.svg' },
  { re: /centos/i, file: 'os-centos.svg' },
  { re: /fedora/i, file: 'os-fedora.svg' },
  { re: /red\s*hat|rhel/i, file: 'os-redhat.svg' },
  { re: /opensuse|suse/i, file: 'os-openSUSE.svg' },
  { re: /oracle/i, file: 'os-oracle.svg' },
  { re: /alibaba|alinux|anolis/i, file: 'os-alibaba.svg' },
  { re: /opencloud|tencent/i, file: 'os-opencloud.svg' },
  { re: /openwrt|immortalwrt/i, file: 'os-openwrt.svg' },
  { re: /istore/i, file: 'os-istore.png' },
  { re: /proxmox|pve/i, file: 'os-proxmox.ico' },
  { re: /synology|dsm/i, file: 'os-synology.ico' },
  { re: /armbian/i, file: 'os-armbian.png' },
  { re: /kali/i, file: 'os-kail.svg' },
  { re: /manjaro/i, file: 'os-manjaro-.svg' },
  { re: /mint/i, file: 'os-mint.svg' },
  { re: /nix/i, file: 'os-nix.svg' },
  { re: /gentoo/i, file: 'os-gentoo.svg' },
  { re: /windows|win\d|server\s*20\d{2}/i, file: 'os-windows.svg' },
  { re: /mac\s*os|darwin|osx/i, file: 'os-macos.svg' }
]

export function resolveOsIconUrl(osString = '', serverBaseUrl = '') {
  const str = String(osString || '').trim()
  for (const rule of OS_RULES) {
    if (rule.re.test(str)) {
      return getStaticAssetUrl(`/os-icons/${rule.file}`, serverBaseUrl)
    }
  }
  return getStaticAssetUrl('/os-icons/os-unknown.svg', serverBaseUrl)
}

export function resolveFlagUrl(regionCode = '', serverBaseUrl = '') {
  const code = String(regionCode || '').trim().toLowerCase()
  if (!/^[a-z]{2,6}$/.test(code)) return ''
  return getStaticAssetUrl(`/flags/${code}.svg`, serverBaseUrl)
}
