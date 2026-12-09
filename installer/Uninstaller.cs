using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Desinstalador - Sistema Operativo DGDRyA")]
[assembly: AssemblyCompany("Dirección General de Delitos Rurales y Ambientales - Policía de Tucumán")]
[assembly: AssemblyProduct("Sistema Operativo DGDRyA")]
[assembly: AssemblyVersion("1.0.0.0")]

namespace DgdryaUninstaller
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool silent = args != null && Array.Exists(args, a => string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase));
            string installDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');

            if (!silent)
            {
                DialogResult confirm = MessageBox.Show(
                    "¿Desea desinstalar el Sistema Operativo DGDRyA de este equipo?\n\n" +
                    "Nota: Por seguridad institucional, su base de datos SQLite y los PDFs cargados en AppData\\Local\\DGDRyA\\data se conservarán intactos.",
                    "Desinstalar Sistema Operativo DGDRyA",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (confirm != DialogResult.Yes) return;
            }

            // 1. Cerrar procesos activos del sistema instalado
            StopProcessesInFolder(installDir);

            // 2. Quitar accesos directos
            try
            {
                string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Sistema Operativo DGDRyA.lnk");
                if (File.Exists(desktopLnk)) File.Delete(desktopLnk);

                string startMenuDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Sistema Operativo DGDRyA");
                if (Directory.Exists(startMenuDir)) Directory.Delete(startMenuDir, true);
            }
            catch { }

            // 3. Quitar registro de Programas y Características de Windows
            try
            {
                Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SistemaOperativoDGDRyA", false);
            }
            catch { }

            // 4. Programar eliminación de la carpeta de instalación tras cerrar este ejecutable
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = "cmd.exe",
                    Arguments = "/C ping 127.0.0.1 -n 3 > nul & rmdir /S /Q \"" + installDir + "\"",
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    WorkingDirectory = Path.GetTempPath()
                };
                Process.Start(psi);
            }
            catch { }

            if (!silent)
            {
                MessageBox.Show(
                    "El Sistema Operativo DGDRyA fue desinstalado correctamente.",
                    "Desinstalación completada",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
        }

        private static void StopProcessesInFolder(string folder)
        {
            string normalized = folder.ToLowerInvariant();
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
                                p.WaitForExit(2000);
                            }
                        }
                        catch { }
                    }
                }
                catch { }
            }
        }
    }
}
