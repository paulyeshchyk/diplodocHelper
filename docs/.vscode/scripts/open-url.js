const url = process.argv[2];
if (!url) {
    console.error('❌ URL not provided');
    process.exit(1);
}

const { spawn } = require('child_process');

async function waitForUrl(targetUrl, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(targetUrl);
            const html = await res.text();
            // Проверяем, что вернулся не directory listing, а реальный контент
            if (res.ok && !html.includes('Index of /')) {
                return;
            }
        } catch {
            // Сервер ещё не поднялся — ждём дальше
        }
        await new Promise((r) => setTimeout(r, 300));
    }
}

(async () => {
    await waitForUrl(url);

    let cmd, args;
    if (process.platform === 'win32') {
        cmd = 'cmd.exe';
        args = ['/c', 'start', '""', url];
    } else if (process.platform === 'darwin') {
        cmd = 'open';
        args = [url];
    } else {
        cmd = 'xdg-open';
        args = [url];
    }

    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.unref();
    process.exit(0);
})();