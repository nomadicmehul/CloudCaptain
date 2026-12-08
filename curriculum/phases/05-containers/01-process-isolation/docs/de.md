<!-- Übersetzt aus en.md bei Commit d7d962becd661e735545d28463234adf1db6ce45. -->

# Prozessisolierung: Ein Container ist nur ein Prozess

*Ein Container ist ein gewöhnlicher Linux-Prozess, dem eine sorgfältig zusammengestellte Reihe von Lügen erzählt wurde.*

## Metadaten

| Feld | Wert |
|---|---|
| Typ | Build |
| Sprachen | Python, Bash |
| Voraussetzungen | Keine |
| Zeit | 90 Minuten |
| Werkzeuge | docker, unshare, lsns, nsenter |

<Quiz stage="pre" />

## Das Problem

Dein Dienst läuft auf deinem Laptop problemlos. In Produktion stirbt er immer wieder mit Exit-Code 137, der Hostname in seinen Logs ist ein zwölfstelliger Hash, und wenn du dich mit exec in den Container begibst, zeigt `ps` zwei Prozesse auf einem Rechner, auf dem dreihundert laufen. Ein Teammitglied fragt, ob ein Container „eine kleine VM“ sei. Du sagst erst ja, dann nein, dann „so ungefähr“.

Hinter jeder dieser Beobachtungen steckt eine andere Kernel-Funktion. Wenn du sie nicht benennen kannst, kannst du sie auch nicht debuggen. Exit-Code 137 kommt von einem cgroup-Speicherlimit, nicht von deinem Code. Der Hash als Hostname stammt von einem UTS-Namespace. Die zwei Prozesse in `ps` entstehen durch einen PID-Namespace und ein neu eingehängtes `/proc`. Nichts davon ist Virtualisierung: Es gibt keinen zweiten Kernel und keinen Hypervisor, sondern nur einen Prozess mit eingeschränkter Sicht auf den Rechner, den er mit allem anderen teilt.

In dieser Lektion baust du diese eingeschränkte Sicht mit ein paar Dutzend Zeilen Python selbst. So kannst du jede Docker-Option, die dir später begegnet, etwas zuordnen, das du bereits selbst eingegeben hast.

## Das Konzept

Ein Container ist ein Prozess mit drei Arten von Einschränkungen:

1. **Namespaces** bestimmen, was der Prozess *sehen* kann: Hostnamen (uts), Prozess-IDs (pid), Mount-Punkte (mnt), Netzwerkschnittstellen (net), IPC-Objekte (ipc), Benutzer-IDs (user).
2. **Control groups (cgroups)** bestimmen, wie viel er *nutzen* kann: Speicher, CPU-Zeit, Anzahl der Prozesse und IO-Bandbreite.
3. **Ein Root-Dateisystem** bestimmt, wohin `/` *zeigt*: ein aus einem Image entpacktes Verzeichnis, in das mit `chroot` oder bei echten Runtimes mit `pivot_root` gewechselt wird.

```mermaid
flowchart LR
  P[Your process] --> NS[Namespaces<br/>what it can see]
  P --> CG[cgroups<br/>how much it can use]
  P --> FS[Root filesystem<br/>where / points]
  NS --> U[uts: hostname]
  NS --> I[pid: process ids]
  NS --> M[mnt: mount table]
  NS --> N[net: interfaces]
  CG --> MEM[memory.max]
  CG --> CPU[cpu.max]
  CG --> PIDS[pids.max]
  FS --> CH[chroot / pivot_root]
```

Jede Einschränkung ist unabhängig. Du kannst einem Prozess einen eigenen Hostnamen geben und ihn trotzdem alle Prozesse des Hosts sehen lassen oder seinen Speicher begrenzen, ohne seine Sicht zu verändern. Docker, Podman und Kubernetes setzen diese Bausteine für dich zusammen und ergänzen Standardwerte (seccomp-Filter, entzogene Capabilities, schreibgeschützte Pfade). Die Bausteine selbst sind Kernel-Funktionen, die jeder Root-Prozess mit zwei Systemaufrufen, `unshare(2)` und `mount(2)`, sowie einigen Schreibzugriffen auf `/sys/fs/cgroup` anfordern kann.

## Selber bauen

Du brauchst einen Linux-Rechner oder eine VM mit Root-Zugriff. Unter macOS oder Windows kannst du die Labor-VM aus der Setup-Phase oder eine kleine Cloud-Instanz verwenden; der `--explain`-Modus des Python-Werkzeugs läuft überall.

### Schritt 1: Den Kernel mit util-linux um die Lügen bitten

`unshare` aus util-linux ruft `unshare(2)` für dich auf. Das ist `code/main.sh`:

```bash
sudo unshare --uts --pid --mount --fork --mount-proc /bin/sh
```

In der neuen Shell:

```bash
hostname box
hostname          # box; in another terminal on the host: still the host's name
ps -eo pid,comm   # only sh and ps; you are PID 1
exit
```

Drei Optionen, drei Namespaces. `--fork` ist nötig, weil ein neuer PID-Namespace nur für *Kinder* des Prozesses gilt, der `unshare` aufgerufen hat. `--mount-proc` hängt `/proc` neu ein, damit `ps` den neuen Namespace statt des Hosts liest.

### Schritt 2: Dieselben Aufrufe aus Python

`code/main.py` macht dasselbe ohne util-linux. Genau darum geht es: Du siehst jeden Aufruf. Die Flags sind einfache Konstanten aus `<sched.h>`:

```python
CLONE_NEWNS  = 0x00020000
CLONE_NEWUTS = 0x04000000
CLONE_NEWPID = 0x20000000

def unshare_flags(namespaces):
    flags = 0
    for namespace in namespaces:
        flags |= NAMESPACE_FLAGS[namespace]
    return flags
```

Der Elternprozess führt unshare und danach fork aus. Der Kindprozess wird zu PID 1 des neuen Namespace, setzt den Hostnamen, macht den Mount-Baum privat, damit nichts zum Host zurückwirkt, hängt ein neues `/proc` ein und führt schließlich deinen Befehl mit `exec` aus:

```python
libc = ctypes.CDLL(None, use_errno=True)
libc.unshare(unshare_flags(spec.namespaces))
pid = os.fork()
if pid == 0:
    libc.sethostname(b"box", 3)
    libc.mount(None, b"/", None, MS_REC | MS_PRIVATE, None)
    libc.mount(b"proc", b"/proc", b"proc", 0, None)
    os.execvp(spec.command[0], spec.command)
os.waitpid(pid, 0)
```

Führe es aus:

```bash
sudo python3 code/main.py --hostname box -- /bin/sh -c 'hostname; ps -eo pid,comm'
```

### Schritt 3: Ein Root-Dateisystem bereitstellen

Ein rootfs ist nur ein Verzeichnis. Nimm eines aus einem Image (das ist vor dem Abschnitt „Anwenden“ unser einziger Kontakt mit Docker):

```bash
mkdir -p /tmp/alpine
docker export "$(docker create alpine:3.22)" | tar -C /tmp/alpine -xf -
ls /tmp/alpine
```

Wechsle nun innerhalb der Namespaces mit `chroot` hinein:

```bash
sudo python3 code/main.py --hostname box --rootfs /tmp/alpine -- /bin/sh -c 'cat /etc/os-release; ls /; ps'
```

Der Prozess sieht Alpines `/`, seinen eigenen Hostnamen und in `ps` nur sich selbst. Er läuft nicht in einer VM; `uname -r` zeigt weiterhin den Kernel des Hosts.

### Schritt 4: Ein Speicherbudget mit cgroup v2

Namespaces begrenzen keine Ressourcen. Dafür erstellt der Elternprozess eine cgroup, schreibt das Limit hinein und fügt die PID des Kindes hinzu. `cgroup_files()` berechnet genau, welche drei Dateien beschrieben werden müssen:

```python
def cgroup_files(spec, pid):
    group = os.path.join(spec.cgroup_base, spec.name)
    return {
        os.path.join(group, "memory.max"): str(parse_memory(spec.memory)),
        os.path.join(group, "memory.swap.max"): "0",
        os.path.join(group, "cgroup.procs"): str(pid),
    }
```

`memory.swap.max` ist die Zeile, die die meisten Tutorials vergessen. Auf einem Host mit Swap wird eine Gruppe, die `memory.max` erreicht, ausgelagert statt beendet; das Limit wird damit eher zu einer Empfehlung. Bei einem Swap-Limit von null hat der Kernel keinen Platz zum Auslagern und der OOM-Killer greift ein. Dockers `--memory` erlaubt ohne `--memory-swap` ebenso viel Swap wie das Speicherlimit; Kubernetes führt Pods mit deaktiviertem Swap aus, sofern der Node nicht ausdrücklich anders konfiguriert ist.

Die Reihenfolge ist genauso wichtig wie die Dateien. Ein nach `cgroup.procs` geschriebener Prozess wechselt allein: Seine bereits erzeugten Kinder bleiben in der cgroup, in der sie gestartet wurden. Führt das Kind `exec` aus, bevor der Elternprozess seine PID geschrieben hat, kann ein schnelles `sh -c 'head | tail'` seine Pipeline bereits in der cgroup des Hosts gestartet haben und das Limit greift nicht. Deshalb wartet das Kind an einer Pipe, bis der Elternprozess es freigibt:

```python
ready_read, ready_write = os.pipe()
pid = os.fork()
if pid == 0:
    if not wait_for_parent(ready_read):   # one byte "1", or end-of-file if the parent failed
        os._exit(1)
    child(spec, libc)
write_cgroup(cgroup_files(spec, pid))
release_child(ready_write)               # now the child may exec
```

runc macht es genauso: `runc init` wartet an seiner Init-Pipe, während der Elternprozess es in die cgroups einordnet, und startet erst danach den Containerprozess.

Beweise, dass das Limit wirkt, indem du mehr Speicher anforderst, als es erlaubt:

```bash
sudo python3 code/main.py --name demo --memory 50M --rootfs /tmp/alpine -- \
  /bin/sh -c 'head -c 200m /dev/zero | tail'
echo "exit code: $?"            # 137 = 128 + SIGKILL, the OOM killer
cat /sys/fs/cgroup/demo/memory.events   # oom_kill 1
```

Dieser Exit-Code 137 ist derselbe wie im Abschnitt „Das Problem“. `main.py` meldet ein durch ein Signal beendetes Kind wie eine Shell: 128 plus die Signalnummer. So erhältst du 137, unabhängig davon, ob der OOM-Killer `tail` in der Pipeline oder die Shell mit PID 1 des Namespace auswählt.

### Schritt 5: Probelauf auf jedem System

`--explain` gibt aus, was passieren würde, ohne den Kernel zu verändern. Genau das prüfen die Tests:

```bash
python3 code/main.py --explain --memory 100M --rootfs /tmp/alpine -- /bin/sh
```

<RunTests />

## Anwenden

Docker kombiniert dieselben drei Bausteine mit besseren Standardwerten in einem Befehl:

```bash
docker run --rm -d --name box --hostname box --memory 100m --pids-limit 50 alpine:3.22 sleep 600
docker exec box sh -c 'hostname; ps -eo pid,comm; cat /sys/fs/cgroup/memory.max; cat /sys/fs/cgroup/pids.max'
```

Betrachte den Container vom Host aus als das, was er ist: einen Prozess.

```bash
PID=$(docker inspect -f '{{.State.Pid}}' box)
sudo lsns -p "$PID"                      # one line per namespace; compare ids with: sudo lsns -p 1
cat /proc/"$PID"/cgroup                  # the cgroup Docker created for it
sudo nsenter -t "$PID" -u -p -m ps -eo pid,comm   # enter its namespaces without docker exec
docker rm -f box
```

Jede verwendete Option entspricht etwas aus dem Abschnitt „Selber bauen“:

| Was du gebaut hast | Docker-Option | Was sie verändert |
|---|---|---|
| `--ns uts` + `sethostname` | `--hostname box` (uts-Namespace ist immer aktiv) | Hostname im Container |
| `--ns pid` + neues `/proc` | Standard; `--pid=host` deaktiviert es | Welche Prozesse sichtbar sind |
| `--ns mnt` + `chroot` | Image-Layer + `-v` Mounts | Was `/` enthält |
| `--ns net` | Standard-Bridge; `--network host` deaktiviert sie | Schnittstellen und Ports |
| `memory.max` | `--memory 100m` | Schwelle für OOM-Kill |
| `pids.max` | `--pids-limit 50` | Fork-Bomben |

Entferne eine Lüge, um den Unterschied zu sehen:

```bash
docker run --rm --pid=host alpine:3.22 ps -eo pid,comm | head   # host processes, visible
docker run --rm --network host alpine:3.22 ip -brief addr        # host interfaces, visible
```

Was Docker zusätzlich bereitstellt und was du nicht gebaut hast: `pivot_root` statt `chroot` (ein Root-Prozess kann aus einem chroot ausbrechen), ein Standard-seccomp-Profil, entzogene Capabilities, ein schreibgeschütztes `/proc/sys`, User-Namespace-Remapping, wenn es aktiviert ist, und Copy-on-Write-Image-Layer statt eines exportierten Verzeichnisses. All das steht auf denselben drei Säulen.

<Quiz stage="check" />

## Bereitstellen

Diese Lektion erzeugt zwei Artefakte, beide in `outputs/`:

- **`prompt-explain-container-isolation.md`**: Füge die Ausgabe von `docker inspect` und `lsns` in einen Assistenten ein. Er erklärt Schicht für Schicht, was der Container isoliert und was nicht, und nennt das Inspect-Feld, das die jeweilige Aussage belegt.
- **`skill-container-isolation-triage.md`**: Ein schrittweiser Skill für Coding Agents (und für dich um drei Uhr morgens), der Namespaces, cgroups und das Root-Dateisystem der Reihe nach durchgeht und mit „Schicht → Nachweis → Lösung“ endet. Lege ihn in `.claude/skills/container-isolation-triage/SKILL.md` oder dem entsprechenden Ordner deines Agents ab.

<ShipIt />

## Übungen

### Einfach

Füge `net` zur Namespace-Liste hinzu (`--ns uts,pid,mnt,net`) und führe darin `ip -brief addr` aus. Erkläre, warum nur `lo` erscheint und warum es deaktiviert ist. Aktiviere es dann mit `ip link set lo up` und pinge `127.0.0.1`.

### Mittel

Füge eine `--cpu`-Option hinzu, die `cpu.max` schreibt. `--cpu 0.5` soll `50000 100000` ergeben. Schreibe zuerst die Tests: eine reine Funktion von einer Gleitkommazahl zum String mit zwei Zahlen, mit Fällen für `0.5`, `1`, `2` und dem ungültigen Wert `0`. Weise die Drosselung mit `sha256sum /dev/zero` und `cpu.stat` nach.

### Schwer

Ersetze `chroot` durch `pivot_root`. Du musst das rootfs per Bind-Mount auf sich selbst einhängen, `pivot_root(new_root, new_root/old_root)` und `chdir("/")` ausführen und anschließend `/old_root` mit `MNT_DETACH` aushängen. Zeige dann den Ausbruch, den `chroot` erlaubt und `pivot_root` verhindert: Erstelle als Root innerhalb eines chroot ein Verzeichnis, wechsle mit `chroot` hinein und führe wiederholt `chdir("..")` aus.

<Quiz stage="post" />

## Schlüsselbegriffe

| Begriff | Häufiges Missverständnis | Genaue Definition |
|---|---|---|
| Namespace | „Namespaces kapseln einen Prozess vollständig ab.“ | Eine Kernel-Funktion, die einem Prozess eine eigene Instanz einer globalen Ressource gibt (Hostname, PID-Tabelle, Mount-Tabelle, Netzwerk-Stack). Sie begrenzt die Sichtbarkeit, nicht die Ressourcennutzung oder Berechtigungen. |
| cgroup | „cgroups isolieren Container.“ | Eine Hierarchie unter `/sys/fs/cgroup`, deren Controller Ressourcen (Speicher, CPU, PIDs, IO) für die einer Gruppe zugeordneten Prozesse erfassen und begrenzen. Sie begrenzt die Nutzung, nicht die Sichtbarkeit. |
| PID 1 | „PID 1 ist nur auf dem Host besonders.“ | Der erste Prozess in einem PID-Namespace. Er räumt verwaiste Prozesse auf und empfängt Signale anders; ein Container, dessen Hauptprozess Signale nicht behandelt, ignoriert `SIGTERM`. Deshalb wartet `docker stop` zehn Sekunden und beendet ihn dann. |
| Root-Dateisystem | „Ein Image ist eine VM-Festplatte.“ | Ein Verzeichnisbaum (entpackte Image-Layer), in den ein Prozess mit `chroot` oder `pivot_root` wechselt. Der Kernel bleibt der des Hosts. |
| chroot vs pivot_root | „Mit chroot ändern Container /.“ | `chroot` ändert die Vorstellung eines Prozesses von `/`, aber Root kann daraus ausbrechen; `pivot_root` tauscht den Root-Mount des Mount-Namespace aus und löst den alten. Das verwenden echte Runtimes. |
| OOM-Kill (Exit 137) | „Die App ist abgestürzt.“ | Der Kernel hat den Prozess mit `SIGKILL` beendet, weil seine cgroup `memory.max` überschritten hat; `memory.events` hält das fest. 137 ist 128 + 9. |
| Mount-Propagation | „Ein neuer Mount-Namespace ist eine Kopie.“ | Mounts können zwischen Namespaces shared, slave oder private sein; neue Namespaces erben auf systemd-Hosts die gemeinsame Propagation. Deshalb markieren Runtimes den Baum zuerst als private. |

## Weiterführende Lektüre

- [Docker Fundamentals](https://cloudcaptain.io/docs/tools/docker/fundamentals): der Referenzleitfaden zu Images, Containern und der Docker Engine, nachdem du nun ihre Grundlagen kennst.
- [Linux Fundamentals](https://cloudcaptain.io/docs/tools/linux/fundamentals): Prozesse, Signale und die Dateisystemhierarchie, auf die sich diese Lektion überall stützt.
- [namespaces(7)](https://man7.org/linux/man-pages/man7/namespaces.7.html) und [cgroups(7)](https://man7.org/linux/man-pages/man7/cgroups.7.html): die maßgeblichen Beschreibungen, kürzer als erwartet.
- [Containers From Scratch, Liz Rice (GOTO 2018)](https://www.youtube.com/watch?v=8fi7uSYlOdc): derselbe Aufbau in Go, live, in vierzig Minuten.
- [Kubernetes: pivot_root in runc](https://github.com/opencontainers/runc/blob/main/libcontainer/rootfs_linux.go): Lies `pivotRoot()`, um die schwere Übung in der Praxis zu sehen.
