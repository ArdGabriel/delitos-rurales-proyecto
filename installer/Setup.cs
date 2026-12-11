using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Instalador - Sistema Operativo DGDRyA")]
[assembly: AssemblyDescription("Instalador Liviano del Sistema de Registro Operativo, Mapa Delictual y Centro Estadístico - DGDRyA")]
[assembly: AssemblyCompany("Dirección General de Delitos Rurales y Ambientales - Policía de Tucumán")]
[assembly: AssemblyProduct("Sistema Operativo DGDRyA")]
[assembly: AssemblyVersion("1.0.1.0")]
[assembly: AssemblyFileVersion("1.0.1.0")]

namespace DgdryaSetup
{
    internal sealed class SetupForm : Form
    {
        private readonly TextBox txtPath;
        private readonly Button btnBrowse;
        private readonly CheckBox chkDesktop;
        private readonly CheckBox chkStartMenu;
        private readonly CheckBox chkSeedData;
        private readonly CheckBox chkLaunchNow;
        private readonly ProgressBar progressBar;
        private readonly Label lblProgress;
        private readonly Button btnInstall;
        private readonly Button btnCancel;
        private readonly string safeDefaultDir;
        private bool isInstalling;
        private bool installCompleted;
        private string installedExePath;

        public SetupForm()
        {
            Text = "Instalador — Sistema Operativo DGDRyA v1.0";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = true;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(600, 468);
            BackColor = Color.FromArgb(245, 248, 246);
            Font = new Font("Segoe UI", 9.25f, FontStyle.Regular);

            safeDefaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs",
                "DGDRyA"
            );

            Icon selfIcon = null;
            try { selfIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            if (selfIcon != null) Icon = selfIcon;

            Panel header = new Panel
            {
                Dock = DockStyle.Top,
                Height = 104,
                BackColor = Color.FromArgb(11, 46, 28)
            };

            Panel goldStripe = new Panel
            {
                Dock = DockStyle.Bottom,
                Height = 4,
                BackColor = Color.FromArgb(201, 162, 39)
            };
            header.Controls.Add(goldStripe);

            PictureBox shieldBox = new PictureBox
            {
                Size = new Size(62, 62),
                Location = new Point(24, 20),
                SizeMode = PictureBoxSizeMode.Zoom,
                BackColor = Color.Transparent
            };
            if (selfIcon != null)
            {
                try { shieldBox.Image = new Icon(selfIcon, new Size(64, 64)).ToBitmap(); }
                catch { shieldBox.Image = selfIcon.ToBitmap(); }
            }
            header.Controls.Add(shieldBox);

            Label lblKicker = new Label
            {
                Text = "POLICÍA DE TUCUMÁN · DIRECCIÓN GENERAL DE DELITOS RURALES Y AMBIENTALES",
                Font = new Font("Segoe UI", 7.8f, FontStyle.Bold),
                ForeColor = Color.FromArgb(228, 197, 98),
                AutoSize = true,
                Location = new Point(102, 20)
            };
            header.Controls.Add(lblKicker);

            Label lblTitle = new Label
            {
                Text = "Sistema Operativo, Mapa Delictual y Estadística",
                Font = new Font("Segoe UI", 14f, FontStyle.Bold),
                ForeColor = Color.White,
                AutoSize = true,
                Location = new Point(100, 39)
            };
            header.Controls.Add(lblTitle);

            Label lblSub = new Label
            {
                Text = "Instalación rápida y liviana en disco local (sin bloqueo de OneDrive ni consumo extra de RAM)",
                Font = new Font("Segoe UI", 8.5f, FontStyle.Regular),
                ForeColor = Color.FromArgb(195, 222, 207),
                AutoSize = true,
                Location = new Point(102, 69)
            };
            header.Controls.Add(lblSub);

            Controls.Add(header);

            Label lblFolder = new Label
            {
                Text = "Carpeta local del programa (recomendada fuera de OneDrive):",
                Font = new Font("Segoe UI", 9.25f, FontStyle.Bold),
                ForeColor = Color.FromArgb(20, 44, 30),
                AutoSize = true,
                Location = new Point(26, 120)
            };
            Controls.Add(lblFolder);

            txtPath = new TextBox
            {
                Text = safeDefaultDir,
                Location = new Point(26, 144),
                Size = new Size(442, 27),
                Font = new Font("Segoe UI", 9.5f)
            };
            Controls.Add(txtPath);

            btnBrowse = new Button
            {
                Text = "Examinar...",
                Location = new Point(476, 142),
                Size = new Size(98, 29),
                BackColor = Color.White,
                FlatStyle = FlatStyle.System
            };
            btnBrowse.Click += OnBrowseFolder;
            Controls.Add(btnBrowse);

            GroupBox grpOptions = new GroupBox
            {
                Text = "Opciones de instalación",
                Font = new Font("Segoe UI", 9.25f, FontStyle.Bold),
                ForeColor = Color.FromArgb(20, 44, 30),
                Location = new Point(26, 186),
                Size = new Size(548, 150)
            };

            Font optFont = new Font("Segoe UI", 9.25f, FontStyle.Regular);

            chkDesktop = new CheckBox
            {
                Text = "Crear ícono de acceso directo en el Escritorio (\"Sistema Operativo DGDRyA\")",
                Font = optFont,
                Checked = true,
                AutoSize = true,
                Location = new Point(16, 28)
            };
            grpOptions.Controls.Add(chkDesktop);

            chkStartMenu = new CheckBox
            {
                Text = "Agregar programa al Menú Inicio de Windows",
                Font = optFont,
                Checked = true,
                AutoSize = true,
                Location = new Point(16, 56)
            };
            grpOptions.Controls.Add(chkStartMenu);

            chkSeedData = new CheckBox
            {
                Text = "Inicializar con base operativa precargada (130 Comisarías, catálogos y datos actuales)",
                Font = optFont,
                Checked = true,
                AutoSize = true,
                Location = new Point(16, 84)
            };
            grpOptions.Controls.Add(chkSeedData);

            chkLaunchNow = new CheckBox
            {
                Text = "Abrir el Sistema Operativo DGDRyA al finalizar",
                Font = optFont,
                Checked = true,
                AutoSize = true,
                Location = new Point(16, 112)
            };
            grpOptions.Controls.Add(chkLaunchNow);

            Controls.Add(grpOptions);

            bool hasNode = InstallerEngine.IsNodeInstalledOnMachine();
            lblProgress = new Label
            {
                Text = hasNode
                    ? "Motor Node.js detectado en el equipo. Listo para instalar en menos de 2 segundos."
                    : "Atención: No se detectó Node.js v22+ en este equipo (necesario para ejecutar el servidor local).",
                Font = new Font("Segoe UI", 8.5f, FontStyle.Regular),
                ForeColor = hasNode ? Color.FromArgb(62, 84, 71) : Color.FromArgb(165, 85, 10),
                AutoSize = false,
                Size = new Size(548, 22),
                Location = new Point(26, 350)
            };
            Controls.Add(lblProgress);

            progressBar = new ProgressBar
            {
                Location = new Point(26, 376),
                Size = new Size(548, 18),
                Minimum = 0,
                Maximum = 100,
                Value = 0
            };
            Controls.Add(progressBar);

            Panel footer = new Panel
            {
                Dock = DockStyle.Bottom,
                Height = 56,
                BackColor = Color.FromArgb(234, 240, 236)
            };

            btnCancel = new Button
            {
                Text = "Cancelar",
                Size = new Size(106, 34),
                Location = new Point(342, 11),
                FlatStyle = FlatStyle.System
            };
            btnCancel.Click += (s, e) =>
            {
                if (!isInstalling) Close();
            };
            footer.Controls.Add(btnCancel);

            btnInstall = new Button
            {
                Text = "Instalar ahora",
                Size = new Size(136, 34),
                Location = new Point(456, 11),
                BackColor = Color.FromArgb(15, 96, 52),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold)
            };
            btnInstall.FlatAppearance.BorderSize = 0;
            btnInstall.Click += OnInstallClicked;
            footer.Controls.Add(btnInstall);

            Controls.Add(footer);
        }

        private static bool IsOneDrivePath(string candidate)
        {
            if (string.IsNullOrEmpty(candidate)) return false;
            return candidate.IndexOf("\\OneDrive\\", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   candidate.EndsWith("\\OneDrive", StringComparison.OrdinalIgnoreCase);
        }

        private void OnBrowseFolder(object sender, EventArgs e)
        {
            using (FolderBrowserDialog dlg = new FolderBrowserDialog())
            {
                dlg.Description = "Seleccione una carpeta local (fuera de OneDrive) para instalar el Sistema DGDRyA";
                dlg.SelectedPath = txtPath.Text;
                if (dlg.ShowDialog() == DialogResult.OK)
                {
                    string selected = dlg.SelectedPath;
                    if (IsOneDrivePath(selected))
                    {
                        MessageBox.Show(
                            "La carpeta elegida está sincronizada con OneDrive.\n\n" +
                            "Para evitar bloqueos de sincronización y alto consumo de memoria, el programa se instalará en su disco local (" + safeDefaultDir + ") y se creará el acceso directo en su Escritorio.",
                            "Carpeta protegida contra bloqueo de OneDrive",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Information
                        );
                        txtPath.Text = safeDefaultDir;
                        return;
                    }

                    if (!selected.EndsWith("DGDRyA", StringComparison.OrdinalIgnoreCase))
                    {
                        selected = Path.Combine(selected, "DGDRyA");
                    }
                    txtPath.Text = selected;
                }
            }
        }

        private void OnInstallClicked(object sender, EventArgs e)
        {
            if (installCompleted)
            {
                if (chkLaunchNow.Checked && !string.IsNullOrEmpty(installedExePath) && File.Exists(installedExePath))
                {
                    try
                    {
                        Process.Start(new ProcessStartInfo(installedExePath)
                        {
                            WorkingDirectory = Path.GetDirectoryName(installedExePath),
                            UseShellExecute = true
                        });
                    }
                    catch { }
                }
                Close();
                return;
            }

            string targetDir = txtPath.Text.Trim();
            if (string.IsNullOrEmpty(targetDir))
            {
                MessageBox.Show("Indique una carpeta de instalación válida.", "Instalador DGDRyA", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            if (IsOneDrivePath(targetDir))
            {
                MessageBox.Show(
                    "No se debe instalar el motor del programa dentro de una carpeta de OneDrive.\nSe utilizará automáticamente la carpeta local recomendada:\n" + safeDefaultDir + "\n\nEl acceso directo igualmente quedará en su Escritorio.",
                    "Instalador DGDRyA",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
                targetDir = safeDefaultDir;
                txtPath.Text = safeDefaultDir;
            }

            isInstalling = true;
            txtPath.Enabled = false;
            btnBrowse.Enabled = false;
            chkDesktop.Enabled = false;
            chkStartMenu.Enabled = false;
            chkSeedData.Enabled = false;
            btnInstall.Enabled = false;
            btnCancel.Enabled = false;

            bool createDesktop = chkDesktop.Checked;
            bool createStartMenu = chkStartMenu.Checked;
            bool seedData = chkSeedData.Checked;

            int lastReportedPct = -5;
            Thread worker = new Thread(() =>
            {
                try
                {
                    InstallerEngine.RunInstall(
                        targetDir,
                        createDesktop,
                        createStartMenu,
                        seedData,
                        (pct, msg) =>
                        {
                            if (pct == 100 || pct - lastReportedPct >= 4)
                            {
                                lastReportedPct = pct;
                                BeginInvoke(new Action(() =>
                                {
                                    if (!IsDisposed)
                                    {
                                        progressBar.Value = Math.Max(0, Math.Min(100, pct));
                                        lblProgress.Text = msg;
                                    }
                                }));
                            }
                        }
                    );

                    installedExePath = Path.Combine(targetDir, "DGDRyA.exe");
                    BeginInvoke(new Action(() =>
                    {
                        if (IsDisposed) return;
                        isInstalling = false;
                        installCompleted = true;
                        progressBar.Value = 100;
                        lblProgress.Text = "¡Instalación completada! Presione 'Finalizar' para abrir el sistema.";
                        lblProgress.ForeColor = Color.FromArgb(14, 107, 56);
                        lblProgress.Font = new Font("Segoe UI", 8.75f, FontStyle.Bold);
                        btnInstall.Text = "Finalizar";
                        btnInstall.Enabled = true;
                    }));
                }
                catch (Exception ex)
                {
                    BeginInvoke(new Action(() =>
                    {
                        if (IsDisposed) return;
                        isInstalling = false;
                        txtPath.Enabled = true;
                        btnBrowse.Enabled = true;
                        chkDesktop.Enabled = true;
                        chkStartMenu.Enabled = true;
                        chkSeedData.Enabled = true;
                        btnInstall.Enabled = true;
                        btnCancel.Enabled = true;
                        lblProgress.Text = "Error durante la instalación.";
                        MessageBox.Show(
                            "Ocurrió un problema al instalar el programa:\n\n" + ex.Message,
                            "Error de instalación",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                    }));
                }
            });
            worker.IsBackground = true;
            worker.Start();
        }
    }

    internal static class InstallerEngine
    {
        public static bool IsNodeInstalledOnMachine()
        {
            string[] candidates = new[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"nodejs\node.exe"),
                @"C:\Program Files\nodejs\node.exe",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\nodejs\node.exe")
            };
            foreach (string c in candidates)
            {
                if (!string.IsNullOrEmpty(c) && File.Exists(c)) return true;
            }
            return false;
        }

        public static void RunInstall(
            string targetDir,
            bool createDesktopShortcut,
            bool createStartMenuShortcut,
            bool copyInitialSeedDb,
            Action<int, string> onProgress
        )
        {
            onProgress(5, "Verificando instancias previas...");
            StopRunningInstalledInstances(targetDir);

            onProgress(10, "Creando carpeta de instalación local...");
            Directory.CreateDirectory(targetDir);

            // Si junto al Setup.exe hay un node.exe portátil opcional, copiarlo a runtime/
            string externalNode = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "node.exe");
            if (File.Exists(externalNode))
            {
                string rtDir = Path.Combine(targetDir, "runtime");
                Directory.CreateDirectory(rtDir);
                File.Copy(externalNode, Path.Combine(rtDir, "node.exe"), true);
            }

            using (Stream payloadStream = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            {
                if (payloadStream == null)
                {
                    throw new InvalidOperationException("El instalador no contiene el paquete payload.zip.");
                }

                using (ZipArchive archive = new ZipArchive(payloadStream, ZipArchiveMode.Read))
                {
                    int total = Math.Max(1, archive.Entries.Count);
                    int index = 0;

                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        index++;
                        int pct = 15 + (int)Math.Round((index * 65.0) / total);
                        string relPath = entry.FullName.Replace('/', Path.DirectorySeparatorChar);

                        if (string.Equals(entry.FullName, "seed/dgdrya.sqlite", StringComparison.OrdinalIgnoreCase))
                        {
                            if (copyInitialSeedDb)
                            {
                                string userDataDir = Path.Combine(
                                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                    "DGDRyA",
                                    "data"
                                );
                                Directory.CreateDirectory(userDataDir);
                                string targetDb = Path.Combine(userDataDir, "dgdrya.sqlite");
                                if (!File.Exists(targetDb))
                                {
                                    onProgress(pct, "Inicializando base de datos operativa...");
                                    entry.ExtractToFile(targetDb, false);
                                }
                            }
                            continue;
                        }

                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(Path.Combine(targetDir, relPath));
                            continue;
                        }

                        string destFile = Path.Combine(targetDir, relPath);
                        string destFolder = Path.GetDirectoryName(destFile);
                        if (!string.IsNullOrEmpty(destFolder))
                        {
                            Directory.CreateDirectory(destFolder);
                        }

                        onProgress(pct, "Copiando archivos del sistema...");
                        entry.ExtractToFile(destFile, true);
                    }
                }
            }

            string exePath = Path.Combine(targetDir, "DGDRyA.exe");
            string icoPath = Path.Combine(targetDir, "dgdrya-hd.ico");
            string uninstallerPath = Path.Combine(targetDir, "Desinstalar_DGDRyA.exe");

            if (createDesktopShortcut)
            {
                onProgress(86, "Creando acceso directo en el Escritorio...");
                string desktopLnk = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                    "Sistema Operativo DGDRyA.lnk"
                );
                CreateShortcut(desktopLnk, exePath, targetDir, icoPath, "Sistema Operativo, Mapa Delictual y Estadística - DGDRyA");
            }

            if (createStartMenuShortcut)
            {
                onProgress(92, "Registrando en el Menú Inicio...");
                string startMenuFolder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    "Sistema Operativo DGDRyA"
                );
                Directory.CreateDirectory(startMenuFolder);
                CreateShortcut(
                    Path.Combine(startMenuFolder, "Sistema Operativo DGDRyA.lnk"),
                    exePath,
                    targetDir,
                    icoPath,
                    "Abrir Sistema Operativo DGDRyA"
                );
                if (File.Exists(uninstallerPath))
                {
                    CreateShortcut(
                        Path.Combine(startMenuFolder, "Desinstalar Sistema DGDRyA.lnk"),
                        uninstallerPath,
                        targetDir,
                        icoPath,
                        "Desinstalar Sistema Operativo DGDRyA"
                    );
                }
            }

            onProgress(97, "Registrando aplicación en Windows...");
            RegisterUninstaller(targetDir, exePath, icoPath, uninstallerPath);
            onProgress(100, "Instalación finalizada.");
        }

        private static void StopRunningInstalledInstances(string folder)
        {
            if (!Directory.Exists(folder)) return;
            string normalized = folder.TrimEnd('\\', '/').ToLowerInvariant();
            foreach (string procName in new[] { "DGDRyA", "node" })
            {
                try
                {
                    foreach (Process p in Process.GetProcessesByName(procName))
                    {
                        try
                        {
                            string path = p.MainModule != null ? p.MainModule.FileName : "";
                            if (!string.IsNullOrEmpty(path) && path.ToLowerInvariant().StartsWith(normalized))
                            {
                                p.Kill();
                                p.WaitForExit(1500);
                            }
                        }
                        catch { }
                    }
                }
                catch { }
            }
        }

        private static void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string iconPath, string description)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) return;
            object shell = Activator.CreateInstance(shellType);
            object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
            Type scType = shortcut.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
            if (File.Exists(iconPath))
            {
                scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { iconPath + ",0" });
            }
            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
        }

        private static void RegisterUninstaller(string installDir, string exePath, string icoPath, string uninstallerPath)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SistemaOperativoDGDRyA"))
                {
                    if (key == null) return;
                    key.SetValue("DisplayName", "Sistema Operativo DGDRyA - Policía de Tucumán");
                    key.SetValue("DisplayVersion", "1.0.1");
                    key.SetValue("Publisher", "Dirección General de Delitos Rurales y Ambientales (DGDRyA)");
                    key.SetValue("InstallLocation", installDir);
                    key.SetValue("DisplayIcon", File.Exists(icoPath) ? icoPath : exePath);
                    key.SetValue("UninstallString", "\"" + uninstallerPath + "\"");
                    key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                }
            }
            catch { }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            if (args != null && Array.Exists(args, a => string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase)))
            {
                string customDir = null;
                for (int i = 0; i < args.Length - 1; i++)
                {
                    if (string.Equals(args[i], "--dir", StringComparison.OrdinalIgnoreCase))
                    {
                        customDir = args[i + 1];
                    }
                }
                string target = !string.IsNullOrEmpty(customDir)
                    ? customDir
                    : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "DGDRyA");

                bool noShortcuts = Array.Exists(args, a => string.Equals(a, "--no-shortcuts", StringComparison.OrdinalIgnoreCase));
                try
                {
                    InstallerEngine.RunInstall(target, !noShortcuts, !noShortcuts, true, (pct, msg) => { });
                    return 0;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine(ex.ToString());
                    return 1;
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
            return 0;
        }
    }
}
