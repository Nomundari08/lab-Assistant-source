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

### Production өгөгдөл шалгах, нууц үг шинэчлэх, backup/restore

AidoLab-ийн **Environment variables / Secrets** тохиргоонд `ADMIN_USER`, `ADMIN_PASSWORD` (secret), `DATA_DIR=/app/data`, `NODE_ENV=production`, `PORT=3000` тохируулна. Эхний админ үүсэхэд `ADMIN_PASSWORD` шаардлагатай; DB-д админ байвал энэ хувьсагч нууц үгийг өөрчлөхгүй. `DATA_DIR` заасан яг тэр замд persistent volume mount хийж, контейнерийн `node` хэрэглэгч бичих эрхтэйг баталгаажуулна. Энэ repository AidoLab-ийн бодит volume тохиргоог өөрөө тогтоож чадахгүй.

Compose ашигладаг сервер дээр, төслийн `deploy/` хавтаснаас:

```bash
docker compose exec lab npm run db:status
docker compose exec -it lab npm run admin:reset-password
```

`db:status` нь зөвхөн DB зам, integrity болон хүснэгт тус бүрийн мөрийн тоог харуулна; нэвтрэх нэр, нууц үгийг харуулахгүй. Нууц үг шинэчлэх команд `ADMIN_USER`-ийг, байхгүй бол `admin` нэрийг сонгож зөвхөн байгаа админ мөрийг шинэчилнэ; интерактив терминал дээр нууц үгийг нууцалж асууна. Одоо байгаа админы нэр өөр бол аргумент болгон өгнө (`npm run admin:reset-password -- <username>`). Бүртгэл байхгүй бол шинээр админ үүсгэхгүй.

Backup нь SQLite snapshot болон `secret.key`, upload, standards catalog, credential CSV зэрэг `DATA_DIR`-ийн бусад файлыг хамтад нь агуулна. Хэрэв `CODE_ENC_KEY` тохируулсан бол түүний утгыг backup-д бичихгүй; платформын secret store-д хадгалж, restore хийсний дараа ижил утгаар тохируулна. Backup файлд credential өгөгдөл агуулагдаж болох тул зөвхөн эрх нь хязгаарласан хамгаалалттай хадгалалтын хавтас ашиглана. Жишээ:

```bash
docker compose exec lab mkdir -p /tmp/lab-backups
docker compose exec lab npm run db:backup -- /tmp/lab-backups/lab-20261215
sudo install -d -m 700 /var/backups/lab-assistant
docker cp "$(docker compose ps -q lab):/tmp/lab-backups/lab-20261215" /var/backups/lab-assistant/
```

Restore нь эх DB-г өөрчлөхгүй бөгөөд зөвхөн **байхгүй шинэ DATA_DIR** үүсгэнэ. Одоогийн DB-г хэвээр үлдээн, тусдаа замд сэргээж шалгасны дараа аппын `DATA_DIR` болон persistent volume mount-ыг шинэ замд шилжүүлнэ:

```bash
docker cp /var/backups/lab-assistant/lab-20261215 "$(docker compose ps -q lab):/tmp/lab-20261215"
docker compose exec lab npm run db:restore -- /tmp/lab-20261215 /app/data/restored-20261215
```

Дээрх сэргээсэн замыг persistent volume-д хадгалж `DATA_DIR=/app/data/restored-20261215` болгон тохируулсны дараа аппыг асаана. Backup эсвэл restore destination өмнө нь байвал команд дарж бичихгүйгээр алдаа өгнө. Restore хийхийн өмнө maintenance window авч, аппын бичилтийг түр зогсоох нь зөв.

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
