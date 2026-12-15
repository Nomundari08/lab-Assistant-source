# Серверт байршуулах (байнгын нийтийн хаяг)

Үр дүн:
- **https://lab.ТАНЫ-ДОМЭЙН** — лабораторийн сайт (харилцагч, админ)
- **https://n8n.ТАНЫ-ДОМЭЙН** — n8n (чатбот, мэдэгдлийн workflow)

HTTPS гэрчилгээг Caddy автоматаар (Let's Encrypt) авч, сунгана.

## Танд хэрэгтэй зүйлс

| Зүйл | Санал |
|---|---|
| **VPS сервер** | Ubuntu 24.04, 2 vCPU, **4 GB RAM**, 40 GB диск (Hetzner, DigitalOcean, Vultr эсвэл Монголын дата төв). Сард ~5–12$ |
| **Домэйн нэр** | жишээ: `lab-assistant.mn` (datacom.mn, GoDaddy, Namecheap г.м.) |

## 1. Домэйны DNS тохируулах
Домэйн бүртгэгчийн DNS хэсэгт хоёр **A record** нэмнэ (утга нь серверийн IP):

| Нэр | Төрөл | Утга |
|---|---|---|
| `lab` | A | СЕРВЕРИЙН_IP |
| `n8n` | A | СЕРВЕРИЙН_IP |

## 2. Сервер бэлдэх (нэг удаа)
```bash
ssh root@СЕРВЕРИЙН_IP
curl -fsSL https://get.docker.com | sh      # Docker суулгах
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```
Өөрийн компьютерээс SSH түлхүүрээр нэвтэрдэг болгох: `ssh-copy-id root@СЕРВЕРИЙН_IP`

## 3. Тохиргоо (өөрийн компьютер дээр)
```bash
cp deploy/.env.example deploy/.env
# deploy/.env дотор DOMAIN=таны-домэйн.mn, ACME_EMAIL=таны@имэйл тохируулна.
# Өөрийн сайтад тохирох APP_URL-ийг бас тохируулна.
```
Сайтын `.env` автоматаар хуулагдана; серверийн хаягууд (`APP_URL`, n8n webhook г.м.) `docker-compose.yml`-д автоматаар тохирно.

## 4. Байршуулах
```bash
./deploy/push.sh root@СЕРВЕРИЙН_IP --with-data    # анх удаа: өгөгдөл + n8n-ийг хамт
```
Скрипт: серверт зориулсан workflow үүсгэх → код, өгөгдлийн сан, n8n-ийн workflow/credential-ийг хуулах → Docker-оор асаах → workflow нийтлэх.

Дараа нь кодыг шинэчлэх бол: `./deploy/push.sh root@СЕРВЕРИЙН_IP` (өгөгдлийг дарахгүй).

Production-ийн анхны асаалтаас өмнө `.env` файлд `ADMIN_USER` болон хүчтэй `ADMIN_PASSWORD` тохируулна. Нэвтрэх данснууд `DATA_DIR` дахь `lab.db`-д хадгалагддаг тул AidoLab зэрэг контейнер платформд `/app/data`-г persistent volume-д mount хийнэ. `ADMIN_PASSWORD` нь зөвхөн админ бүртгэлгүй шинэ DB-д хэрэглэгдэнэ; одоо байгаа DB-ийн нууц үгийг өөрчлөхгүй. SQLite файлыг local болон production хооронд солихын оронд production-ийн одоогийн DB-г хадгалж, алга болсон бол нөөцөөс сэргээнэ үү.

> ⚠️ `--with-data` нь серверийн өгөгдлийг таны компьютерийн өгөгдлөөр **дарна**. Сервер ашиглалтад орсны дараа дахин бүү хэрэглэ.

## 5. Google-д шинэ хаяг нэмэх
Google Cloud Console → **Credentials → OAuth client** → *Authorized redirect URIs*-д нэмнэ:
```
https://n8n.ТАНЫ-ДОМЭЙН/rest/oauth2-credential/callback
```
(Холбогдсон Gmail/Sheets credential-ууд хуулагдсан тул шууд ажиллана; дахин холбох үед энэ хаяг хэрэгтэй.)

## 6. Шалгах
- https://lab.ТАНЫ-ДОМЭЙН нээгдэж, нэвтрэх
- Чатбот хариулах
- https://n8n.ТАНЫ-ДОМЭЙН → 3 workflow идэвхтэй

## 7. Жинхэнэ горимд шилжих (бэлэн болсон үед)
`.env`-ээс `RESULT_NOTIFY_TEST_TO=...` мөрийг устгаад `./deploy/push.sh root@СЕРВЕРИЙН_IP` — харилцагчдад "Шинжилгээний хариу гарлаа" имэйл жинхэнэ хаяг руу нь, сайтын зөв холбоостой очно.

## Өдөр тутмын ажиллагаа
```bash
ssh root@СЕРВЕРИЙН_IP
cd /opt/lab-assistant/deploy
docker compose ps                 # төлөв
docker compose logs -f lab        # сайтын лог
docker compose restart            # дахин асаах
```

**Нөөцлөлт** (долоо хоног бүр): `/opt/lab-assistant/data` ба `/opt/lab-assistant/n8n-data` хавтсыг хуулж хадгална. `data/secret.key` ба `n8n-data/config` алга болбол нэвтрэх кодууд болон n8n credential-уудыг сэргээх боломжгүй.
