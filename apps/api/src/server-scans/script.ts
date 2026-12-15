// The script a server runs to send its scans, served at GET /api/server-scan/script. It only
// collects raw command output: report.ts reads it and checks.ts judges it, so checks can improve
// without anyone updating the script on their servers.
//
// Written as String.raw so the shell text stays as it is. It must not contain a dollar sign
// directly followed by a brace, or a backtick: dpkg-query's format below builds them from $d.

export const SCRIPT_VERSION = 1;

export const SERVER_SCAN_SCRIPT = String.raw`#!/bin/sh
# Isolator server scan, version 1.
#
# Reads what Isolator needs to know about this server and sends it to your Isolator: the
# operating system, installed packages, waiting updates, listening ports, and the settings of
# the SSH server, the firewall and the clock. A scan only reads. It installs, starts and changes
# nothing, and sends no file contents beyond /etc/os-release and the firewall rules.
#
#   sudo sh isolator-scan.sh install <Isolator address>
#       Asks for the token, saves the address and token, scans once a day, and sends the first
#       scan now. It asks rather than taking the token on the command line, which sudo logs.
#   sudo isolator-scan             Scans now, with the saved address and token.
#   sudo isolator-scan print       Shows what a scan sends, and sends nothing.
#   sudo isolator-scan uninstall   Removes the script, its settings and the daily scan.
#
# Run it as root: the SSH server's settings and the firewall can only be read by root.

PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
LC_ALL=C
export PATH LC_ALL
umask 077

VERSION=1
CONF=/etc/isolator-scan.conf
TARGET=/usr/local/sbin/isolator-scan
CRON=/etc/cron.d/isolator-scan
UNIT=/etc/systemd/system/isolator-scan

fail() {
  echo "isolator-scan: $*" >&2
  exit 1
}

has() {
  command -v "$1" >/dev/null 2>&1
}

section() {
  printf '\n@@isolator %s\n' "$1"
}

collect() {
  echo "@@isolator-scan $VERSION"

  section user
  id -u

  section os-release
  cat /etc/os-release 2>/dev/null

  section hostname
  cat /proc/sys/kernel/hostname 2>/dev/null

  section fqdn
  hostname -f 2>/dev/null

  section uname
  uname -srm

  section uptime
  cat /proc/uptime 2>/dev/null

  section addresses
  if has ip; then
    ip -o addr show scope global 2>/dev/null
  else
    hostname -I 2>/dev/null
  fi

  if has dpkg-query; then
    d='$'
    section dpkg
    dpkg-query -W -f "$d{db:Status-Abbrev}\t$d{binary:Package}\t$d{Version}\n" 2>/dev/null

    section apt-upgrades
    apt-get -s -o Debug::NoLocking=1 dist-upgrade 2>/dev/null | grep '^Inst '

    section apt-lists
    for list in /var/lib/apt/lists/*Packages*; do
      [ -e "$list" ] && date -r "$list" +%s 2>/dev/null
    done | sort -n | tail -n 1

    section apt-periodic
    apt-config dump 2>/dev/null | grep '^APT::Periodic::'
  fi

  if has rpm; then
    section rpm
    rpm -qa --qf '%{NAME}\t%{VERSION}-%{RELEASE}\n' 2>/dev/null

    section dnf-security
    if has dnf; then
      dnf -C -q updateinfo list --security 2>/dev/null
      echo "isolator:exit $?"
    elif has yum; then
      yum -C -q updateinfo list security 2>/dev/null
      echo "isolator:exit $?"
    fi

    section dnf-automatic
    if has systemctl; then
      for unit in dnf-automatic-install.timer dnf-automatic.timer dnf5-automatic.timer; do
        echo "$unit $(systemctl is-enabled "$unit" 2>/dev/null)"
      done
    fi
    grep -h '^[[:space:]]*apply_updates' /etc/dnf/automatic.conf /etc/dnf/dnf5-plugins/automatic.conf 2>/dev/null
  fi

  section reboot
  if [ -f /run/reboot-required ] || [ -f /var/run/reboot-required ]; then
    echo "flag required"
    cat /run/reboot-required.pkgs /var/run/reboot-required.pkgs 2>/dev/null | sort -u | sed 's/^/package /'
  fi
  if has needs-restarting; then
    needs-restarting -r >/dev/null 2>&1
    echo "needs-restarting $?"
  fi
  echo "running $(uname -r)"
  for kernel in /boot/vmlinuz-*; do
    [ -e "$kernel" ] && echo "installed $(basename "$kernel" | sed 's/^vmlinuz-//')"
  done

  section sshd
  if has sshd; then
    sshd -T 2>/dev/null || echo "isolator:unreadable"
  else
    echo "isolator:missing"
  fi

  section firewall
  if has ufw; then
    echo "ufw $(ufw status 2>/dev/null | head -n 1)"
  fi
  if has firewall-cmd; then
    echo "firewalld $(firewall-cmd --state 2>/dev/null)"
  fi

  section iptables
  iptables -S INPUT 2>/dev/null
  ip6tables -S INPUT 2>/dev/null

  section nftables
  nft list ruleset 2>/dev/null | head -n 5000

  section listening
  if has ss; then
    ss -Htulpn 2>/dev/null
  elif has netstat; then
    netstat -tulpn 2>/dev/null
  fi

  section time
  if has timedatectl; then
    timedatectl status 2>/dev/null | grep -i 'synchronized'
  fi
  if has chronyc; then
    chronyc -n tracking 2>/dev/null | grep -i '^Leap status'
  fi
}

send() {
  [ -n "$URL" ] && [ -n "$TOKEN" ] || fail "no address or token. Run install first."
  report=$(mktemp) && headers=$(mktemp) && answer=$(mktemp) || fail "can't create temporary files"
  trap 'rm -f "$report" "$headers" "$answer"' EXIT
  collect >"$report"

  if has curl; then
    printf 'Authorization: Bearer %s\nContent-Type: text/plain\n' "$TOKEN" >"$headers"
    status=$(curl -sS --max-time 120 -o "$answer" -w '%{http_code}' -H @"$headers" \
      --data-binary @"$report" "$URL/api/server-scan/reports") || fail "can't reach $URL"
  elif has wget; then
    printf 'header = Authorization: Bearer %s\nheader = Content-Type: text/plain\n' "$TOKEN" >"$headers"
    if wget -q --config="$headers" --content-on-error --post-file="$report" -O "$answer" \
      "$URL/api/server-scan/reports"; then
      status=200
    else
      status=0
    fi
  else
    fail "needs curl or wget to send the scan"
  fi

  cat "$answer"
  echo
  case "$status" in
    2*) ;;
    *) exit 1 ;;
  esac
}

load() {
  if [ -n "$ISOLATOR_URL" ] && [ -n "$ISOLATOR_TOKEN" ]; then
    URL=$ISOLATOR_URL
    TOKEN=$ISOLATOR_TOKEN
    return
  fi
  [ -r "$CONF" ] || fail "no settings in $CONF. Run install first, as root."
  URL=$(sed -n 's/^url=//p' "$CONF")
  TOKEN=$(sed -n 's/^token=//p' "$CONF")
}

install_scan() {
  [ "$(id -u)" = 0 ] || fail "run install as root, for example with sudo"
  [ -f "$0" ] || fail "download the script first, then run it with sh"
  url=$(printf '%s' "$1" | sed 's:/*$::')
  case "$url" in
    http://* | https://*) ;;
    *) fail "give Isolator's address, such as https://isolator.example.com" ;;
  esac
  # Enter keeps the token saved for the same address, so installing again updates the script.
  saved=
  if [ -r "$CONF" ] && [ "$(sed -n 's/^url=//p' "$CONF")" = "$url" ]; then
    saved=$(sed -n 's/^token=//p' "$CONF")
    printf "Token from the server's asset in Isolator (Enter keeps the saved one): " >&2
  else
    printf "Token from the server's asset in Isolator: " >&2
  fi
  read -r token || token=
  [ -n "$token" ] || token=$saved
  case "$url$token" in
    *[!A-Za-z0-9._:/@%~+=_-]*) fail "the address or the token has characters they can't have" ;;
  esac
  [ -n "$token" ] || fail "give the token Isolator showed you"

  cp "$0" "$TARGET" && chmod 700 "$TARGET" || fail "can't copy the script to $TARGET"
  printf 'url=%s\ntoken=%s\n' "$url" "$token" >"$CONF" && chmod 600 "$CONF" || fail "can't write $CONF"

  # A random time, so an Organization's servers don't all send their scans at once.
  time=$(awk 'BEGIN { srand(); print int(rand() * 24), int(rand() * 60) }')
  hour=$(echo "$time" | cut -d ' ' -f 1)
  minute=$(echo "$time" | cut -d ' ' -f 2)
  if [ -d /etc/cron.d ]; then
    printf '# Sends a scan of this server to Isolator once a day.\n%s %s * * * root %s >/dev/null 2>&1\n' \
      "$minute" "$hour" "$TARGET" >"$CRON"
    chmod 644 "$CRON"
    printf 'Scans daily at %02d:%02d, from %s.\n' "$hour" "$minute" "$CRON"
  elif has systemctl; then
    printf '[Unit]\nDescription=Send a scan of this server to Isolator\n\n[Service]\nType=oneshot\nExecStart=%s\n' \
      "$TARGET" >"$UNIT.service"
    printf '[Unit]\nDescription=Send a scan of this server to Isolator daily\n\n[Timer]\nOnCalendar=daily\nRandomizedDelaySec=4h\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n' \
      >"$UNIT.timer"
    chmod 644 "$UNIT.service" "$UNIT.timer"
    systemctl daemon-reload && systemctl enable --now isolator-scan.timer >/dev/null 2>&1
    echo "Scans daily, from the systemd timer isolator-scan.timer."
  else
    echo "No cron or systemd here, so it won't scan by itself. Run $TARGET once a day."
  fi

  URL=$url
  TOKEN=$token
  send
}

uninstall_scan() {
  [ "$(id -u)" = 0 ] || fail "run uninstall as root, for example with sudo"
  rm -f "$TARGET" "$CONF" "$CRON"
  if [ -f "$UNIT.timer" ]; then
    systemctl disable --now isolator-scan.timer >/dev/null 2>&1
    rm -f "$UNIT.timer" "$UNIT.service"
    systemctl daemon-reload
  fi
  echo "Removed. Isolator keeps the scans it already has."
}

command=scan
[ $# -gt 0 ] && command=$1

case "$command" in
  install)
    [ $# -eq 3 ] && fail "give only the address: the script asks for the token, to keep it out of sudo's log. The token you gave is in that log now, so make a new one on the asset's page."
    [ $# -eq 2 ] || fail "usage: sudo sh isolator-scan.sh install <Isolator address>"
    install_scan "$2"
    ;;
  scan)
    load
    send
    ;;
  print)
    collect
    exit 0
    ;;
  uninstall) uninstall_scan ;;
  *) fail "unknown command $command. Use install, scan, print or uninstall." ;;
esac
`;
