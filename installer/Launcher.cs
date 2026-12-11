using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Sistema Operativo DGDRyA")]
[assembly: AssemblyDescription("Sistema de Registro Operativo, Mapa Delictual y Centro Estadístico - DGDRyA Policía de Tucumán")]
[assembly: AssemblyCompany("Dirección General de Delitos Rurales y Ambientales - Policía de Tucumán")]
[assembly: AssemblyProduct("Sistema Operativo DGDRyA")]
[assembly: AssemblyVersion("1.0.1.0")]
[assembly: AssemblyFileVersion("1.0.1.0")]

namespace DgdryaDesktop
{
    internal sealed class SplashForm : Form
    {
        private readonly Label lblStatus;

        public SplashForm(Icon icon)
        {
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(450, 195);
            BackColor = Color.FromArgb(11, 46, 28);
            ForeColor = Color.White;
            ShowInTaskbar = true;
            TopMost = true;
            Text = "Sistema Operativo DGDRyA";
            if (icon != null) Icon = icon;
            DoubleBuffered = true;

            Panel topAccent = new Panel
            {
                Dock = DockStyle.Top,
                Height = 4,
                BackColor = Color.FromArgb(201, 162, 39)
            };
            Controls.Add(topAccent);

            PictureBox pic = new PictureBox
            {
                Size = new Size(58, 58),
                Location = new Point(26, 36),
                SizeMode = PictureBoxSizeMode.Zoom,
                BackColor = Color.Transparent
            };
            if (icon != null)
            {
                try { pic.Image = new Icon(icon, new Size(64, 64)).ToBitmap(); }
                catch { pic.Image = icon.ToBitmap(); }
            }
            Controls.Add(pic);

            Label lblKicker = new Label
            {
                Text = "POLICÍA DE TUCUMÁN · DGDRyA",
                Font = new Font("Segoe UI", 8.25f, FontStyle.Bold),
                ForeColor = Color.FromArgb(228, 197, 98),
                AutoSize = true,
                Location = new Point(98, 36)
            };
            Controls.Add(lblKicker);

            Label lblTitle = new Label
            {
                Text = "Sistema de Registro Operativo\ny Mapa Delictual",
                Font = new Font("Segoe UI", 13f, FontStyle.Bold),
                ForeColor = Color.White,
                AutoSize = true,
                Location = new Point(96, 55)
            };
            Controls.Add(lblTitle);

            lblStatus = new Label
            {
                Text = "Conectando con el motor operativo local...",
                Font = new Font("Segoe UI", 8.75f, FontStyle.Regular),
                ForeColor = Color.FromArgb(196, 224, 208),
                AutoSize = false,
                Size = new Size(398, 22),
                Location = new Point(26, 134)
            };
            Controls.Add(lblStatus);

            ProgressBar bar = new ProgressBar
            {
                Style = ProgressBarStyle.Marquee,
                MarqueeAnimationSpeed = 25,
                Size = new Size(398, 7),
                Location = new Point(26, 162)
            };
            Controls.Add(bar);
        }

        public void SetStatus(string text)
        {
            if (!IsDisposed) lblStatus.Text = text;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (Pen borderPen = new Pen(Color.FromArgb(46, 104, 71), 1))
            {
                e.Graphics.DrawRectangle(borderPen, 0, 0, Width - 1, Height - 1);
            }
        }
    }

    internal sealed class LauncherContext : ApplicationContext
    {
        private readonly string baseDir;
        private readonly string dataDir;
        private readonly string logsDir;
        private readonly Icon appIcon;
        private readonly NotifyIcon trayIcon;
        private readonly EventWaitHandle reopenEvent;
        private readonly System.Windows.Forms.Timer bootTimer;
        private readonly System.Windows.Forms.Timer ipcTimer;
        private SplashForm splash;
        private Process serverProcess;
        private int activePort = 3001;
        private int bootStep;
        private int waitTicks;

        public LauncherContext(EventWaitHandle reopenSignal)
        {
            reopenEvent = reopenSignal;
            baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            dataDir = Path.Combine(localAppData, "DGDRyA", "data");
            logsDir = Path.Combine(localAppData, "DGDRyA", "logs");
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(logsDir);

            appIcon = LoadAppIcon();

            ContextMenuStrip menu = new ContextMenuStrip();
            ToolStripMenuItem itemOpen = new ToolStripMenuItem("Abrir Sistema Operativo DGDRyA");
            itemOpen.Font = new Font(menu.Font, FontStyle.Bold);
            itemOpen.Click += (s, e) => OpenInDefaultBrowser();

            ToolStripMenuItem itemBackup = new ToolStripMenuItem("Guardar copia de seguridad (.sqlite)...");
            itemBackup.Click += (s, e) => ExportDatabaseBackup();

            ToolStripMenuItem itemDataFolder = new ToolStripMenuItem("Abrir carpeta de Base de Datos y PDFs");
            itemDataFolder.Click += (s, e) => OpenDataFolder();

            ToolStripMenuItem itemExit = new ToolStripMenuItem("Cerrar Sistema DGDRyA");
            itemExit.Click += (s, e) => ShutdownApplication();

            menu.Items.Add(itemOpen);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(itemBackup);
            menu.Items.Add(itemDataFolder);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(itemExit);

            trayIcon = new NotifyIcon
            {
                Icon = appIcon ?? SystemIcons.Shield,
                Text = "Sistema Operativo DGDRyA - Policía de Tucumán",
                ContextMenuStrip = menu,
                Visible = true
            };
            trayIcon.DoubleClick += (s, e) => OpenInDefaultBrowser();

            splash = new SplashForm(appIcon);
            splash.Show();

            // Todo corre en el hilo principal de UI mediante Timer (cero deadlocks entre hilos)
            bootTimer = new System.Windows.Forms.Timer { Interval = 180 };
            bootTimer.Tick += OnBootTick;
            bootTimer.Start();

            ipcTimer = new System.Windows.Forms.Timer { Interval = 800 };
            ipcTimer.Tick += OnIpcTick;
            ipcTimer.Start();
        }

        private void OnIpcTick(object sender, EventArgs e)
        {
            try
            {
                if (reopenEvent != null && reopenEvent.WaitOne(0))
                {
                    if (!IsServerResponding(activePort))
                    {
                        try { StartNodeServer(activePort); } catch { }
                    }
                    OpenInDefaultBrowser();
                }
            }
            catch { }
        }

        private void OnBootTick(object sender, EventArgs e)
        {
            try
            {
                if (bootStep == 0)
                {
                    bootStep = 1;
                    // Si el servidor ya está activo en 3001, abrir de inmediato sin levantar otro proceso
                    if (IsServerResponding(3001))
                    {
                        activePort = 3001;
                        FinishBootAndOpen();
                        return;
                    }

                    activePort = IsTcpPortFree(3001) ? 3001 : FindFreePort(3002, 3030);
                    if (splash != null) splash.SetStatus("Iniciando servidor local y base SQLite...");
                    StartNodeServer(activePort);
                    bootStep = 2;
                    return;
                }

                if (bootStep == 2)
                {
                    waitTicks++;
                    if (IsServerResponding(activePort))
                    {
                        FinishBootAndOpen();
                        return;
                    }

                    if ((serverProcess != null && serverProcess.HasExited) || waitTicks > 55)
                    {
                        bootTimer.Stop();
                        CloseSplash();
                        MessageBox.Show(
                            "No se pudo iniciar el motor local del Sistema DGDRyA.\nVerifique que Node.js esté instalado o revise el registro en:\n" +
                            Path.Combine(logsDir, "server.log"),
                            "Sistema Operativo DGDRyA",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                        ShutdownApplication();
                    }
                }
            }
            catch (Exception ex)
            {
                bootTimer.Stop();
                CloseSplash();
                MessageBox.Show(
                    "Error al iniciar el Sistema Operativo DGDRyA:\n\n" + ex.Message,
                    "Sistema Operativo DGDRyA",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                ShutdownApplication();
            }
        }

        private void FinishBootAndOpen()
        {
            bootTimer.Stop();
            CloseSplash();
            OpenInDefaultBrowser();
        }

        private void CloseSplash()
        {
            if (splash != null)
            {
                try { splash.Close(); splash.Dispose(); } catch { }
                splash = null;
            }
        }

        private Icon LoadAppIcon()
        {
            try
            {
                string icoPath = Path.Combine(baseDir, "dgdrya-hd.ico");
                if (File.Exists(icoPath)) return new Icon(icoPath);
                return Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch
            {
                return SystemIcons.Shield;
            }
        }

        private static string ResolveNodeExecutable(string baseDir)
        {
            string[] candidates = new[]
            {
                Path.Combine(baseDir, "runtime", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"nodejs\node.exe"),
                @"C:\Program Files\nodejs\node.exe",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\nodejs\node.exe")
            };

            foreach (string c in candidates)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
            }

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(';'))
            {
                try
                {
                    string trimmed = dir.Trim();
                    if (string.IsNullOrEmpty(trimmed)) continue;
                    string p = Path.Combine(trimmed, "node.exe");
                    if (File.Exists(p)) return p;
                }
                catch { }
            }

            throw new FileNotFoundException(
                "No se encontró Node.js (node.exe) en el equipo. Instale Node.js LTS (v22 o superior) desde https://nodejs.org."
            );
        }

        private void StartNodeServer(int port)
        {
            string nodeExe = ResolveNodeExecutable(baseDir);
            string appDir = Path.Combine(baseDir, "app");
            string serverScript = Path.Combine(appDir, "server.cjs");
            string distDir = Path.Combine(appDir, "dist");

            if (!File.Exists(serverScript))
            {
                throw new FileNotFoundException("No se encontró el archivo del servidor en: " + serverScript);
            }

            ProcessStartInfo psi = new ProcessStartInfo
            {
                FileName = nodeExe,
                Arguments = "\"" + serverScript + "\"",
                WorkingDirectory = appDir,
                CreateNoWindow = true,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            psi.EnvironmentVariables["PORT"] = port.ToString();
            psi.EnvironmentVariables["DGDRYA_DATA_DIR"] = dataDir;
            psi.EnvironmentVariables["DGDRYA_DIST_DIR"] = distDir;
            psi.EnvironmentVariables["NODE_NO_WARNINGS"] = "1";

            string logFile = Path.Combine(logsDir, "server.log");
            serverProcess = new Process { StartInfo = psi, EnableRaisingEvents = true };
            serverProcess.OutputDataReceived += (s, e) =>
            {
                if (!string.IsNullOrEmpty(e.Data)) AppendLog(logFile, e.Data);
            };
            serverProcess.ErrorDataReceived += (s, e) =>
            {
                if (!string.IsNullOrEmpty(e.Data)) AppendLog(logFile, "[ERR] " + e.Data);
            };

            serverProcess.Start();
            serverProcess.BeginOutputReadLine();
            serverProcess.BeginErrorReadLine();
        }

        private static void AppendLog(string path, string line)
        {
            try
            {
                File.AppendAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + line + Environment.NewLine);
            }
            catch { }
        }

        private static bool IsServerResponding(int port)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/health");
                req.Timeout = 350;
                req.ReadWriteTimeout = 350;
                using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
                {
                    return res.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }

        private static bool IsTcpPortFree(int port)
        {
            try
            {
                TcpListener listener = new TcpListener(IPAddress.Loopback, port);
                listener.Start();
                listener.Stop();
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static int FindFreePort(int start, int end)
        {
            for (int p = start; p <= end; p++)
            {
                if (IsTcpPortFree(p)) return p;
            }
            TcpListener l = new TcpListener(IPAddress.Loopback, 0);
            l.Start();
            int free = ((IPEndPoint)l.LocalEndpoint).Port;
            l.Stop();
            return free;
        }

        private void OpenInDefaultBrowser()
        {
            // Abre directamente en el navegador predeterminado ya activo:
            // Cero perfiles duplicados, cero procesos GPU extra y apertura instantánea.
            string url = "http://127.0.0.1:" + activePort + "/";
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch { }
        }

        private void ExportDatabaseBackup()
        {
            string dbFile = Path.Combine(dataDir, "dgdrya.sqlite");
            if (!File.Exists(dbFile))
            {
                MessageBox.Show("Aún no existe archivo de base de datos en la carpeta local.", "Respaldo DGDRyA", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }

            using (SaveFileDialog dlg = new SaveFileDialog())
            {
                dlg.Title = "Guardar copia de seguridad de la Base Operativa DGDRyA";
                dlg.Filter = "Base de datos SQLite (*.sqlite)|*.sqlite|Todos los archivos (*.*)|*.*";
                dlg.FileName = "Respaldo_DGDRyA_" + DateTime.Now.ToString("yyyy-MM-dd_HHmm") + ".sqlite";
                if (dlg.ShowDialog() == DialogResult.OK)
                {
                    try
                    {
                        File.Copy(dbFile, dlg.FileName, true);
                        MessageBox.Show("Copia de seguridad guardada en:\n" + dlg.FileName, "Respaldo completado", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    }
                    catch (Exception ex)
                    {
                        MessageBox.Show("No se pudo guardar el respaldo: " + ex.Message, "Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    }
                }
            }
        }

        private void OpenDataFolder()
        {
            try
            {
                Process.Start(new ProcessStartInfo("explorer.exe", "\"" + dataDir + "\"") { UseShellExecute = true });
            }
            catch { }
        }

        private void ShutdownApplication()
        {
            try { if (bootTimer != null) bootTimer.Stop(); } catch { }
            try { if (ipcTimer != null) ipcTimer.Stop(); } catch { }
            CloseSplash();

            try
            {
                if (trayIcon != null)
                {
                    trayIcon.Visible = false;
                    trayIcon.Dispose();
                }
            }
            catch { }

            try
            {
                if (serverProcess != null && !serverProcess.HasExited)
                {
                    serverProcess.Kill();
                    serverProcess.WaitForExit(1500);
                }
            }
            catch { }

            Application.Exit();
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            bool createdNew;
            using (Mutex singleInstance = new Mutex(true, @"Local\DGDRyA_Desktop_Launcher_v1", out createdNew))
            using (EventWaitHandle reopenSignal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\DGDRyA_Desktop_OpenWindow_v1"))
            {
                if (!createdNew)
                {
                    reopenSignal.Set();
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new LauncherContext(reopenSignal));
            }
        }
    }
}
