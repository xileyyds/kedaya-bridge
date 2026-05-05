# kedaya-bridge

最小接口封装。

## 用法

```powershell
npm start -- status
npm start -- info <卡密>
npm start -- claim <卡密> 1
npm start -- codex-login '{"accounts":"email----password----mailpass----rt","workers":1,"retries":5,"compactLogs":true}'
npm start -- codex-usage <email> <token>
node src/batch.js accounts.txt cpa
```

## 接口

- `gpt.kedaya.xyz`: `status` / `info` / `claim` / `history`
- `codex.kedaya.xyz`: `login` / `usage` / `download` / `manual_mail` / `after_sale` / `login_failure`

## 服务端

```powershell
npm run serve
```

### 健康检查

- `GET /health`

### 批处理

`POST /batch`

Body:

```json
{
  "accountsText": "email|password\nemail2|password2",
  "format": "cpa"
}
```

或：

```json
{
  "accountsPath": "C:\\path\\to\\accounts.txt",
  "format": "sub2api"
}
```

### 输出

- 目录：`output/`
- 文件名：`<email>-<format>.zip`
