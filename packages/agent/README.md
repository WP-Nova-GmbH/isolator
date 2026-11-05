# isolator-agent

Sends a Linux server's scans to [Isolator](https://github.com/WP-Nova-GmbH/isolator), the self-hosted ISMS for ISO/IEC 27001: its operating system, installed packages and waiting updates, the ports it listens on, and the settings of its SSH server, firewall and clock. Isolator checks them and shows on the server's asset what isn't well configured.

## Install

In Isolator, open the server's asset and choose **Server scan → Set up scan**. Isolator shows a token once, and the command to run on the server:

```sh
sudo npx --yes isolator-agent install https://isolator.example.com isc_…
```

This checks the token with Isolator, copies the agent to `/opt/isolator-agent`, saves the address and token in `/etc/isolator-agent.json` (readable by root only), and starts the `isolator-agent` systemd service. It needs Node.js 18 or later, and a server with dpkg or rpm.

The token can also come from `ISOLATOR_TOKEN` instead of the command line.

## What it does

- It checks in with Isolator every minute, so Isolator shows it is running.
- It scans once a day, or within a minute when someone chooses **Scan now** in Isolator.
- A scan only reads. It runs the same shell script Isolator serves at `/api/server-scan/script`, which installs, starts and changes nothing, and sends no file contents beyond `/etc/os-release` and the firewall rules. The service sees the file system read-only.
- It runs as root, because the SSH server's settings and the firewall can only be read by root.
- Isolator never reaches into the server: the agent only calls out, to the address it was installed with.

## Commands

```sh
isolator-agent status      # checks in once and says which asset this server reports as
isolator-agent print       # shows what a scan sends, and sends nothing
isolator-agent scan        # scans now and sends the scan
journalctl -u isolator-agent -f
sudo isolator-agent uninstall
```

To update, run the install command again with the same token.

## No Node.js?

Use the shell script from the same page in Isolator instead. It sends the same scan once a day from cron, but doesn't check in, so **Scan now** can't reach it.

## License

MIT
