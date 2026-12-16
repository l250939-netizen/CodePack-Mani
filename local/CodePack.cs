using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class CodePack
{
    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder text, int maxCount);

    private sealed class DialogOwner : IWin32Window
    {
        public DialogOwner(IntPtr handle) { Handle = handle; }
        public IntPtr Handle { get; private set; }
    }

    private static DialogResult ShowDialog(CommonDialog dialog)
    {
        var foreground = GetForegroundWindow();
        var title = new StringBuilder(512);
        GetWindowText(foreground, title, title.Capacity);
        if (title.ToString().StartsWith("CodePack", StringComparison.OrdinalIgnoreCase))
            return dialog.ShowDialog(new DialogOwner(foreground));

        using (var owner = new Form {
            TopMost = true, ShowInTaskbar = false, Opacity = 0,
            FormBorderStyle = FormBorderStyle.None, Width = 1, Height = 1
        }) {
            owner.Show();
            return dialog.ShowDialog(owner);
        }
    }

    [STAThread]
    private static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        try {
            if (args.Length == 1 && args[0] == "--folder") {
                using (var picker = new FolderBrowserDialog { Description = "Select the project folder", ShowNewFolderButton = false }) {
                    if (ShowDialog(picker) == DialogResult.OK) PrintPath(picker.SelectedPath);
                }
                return 0;
            }
            if (args.Length == 2 && args[0] == "--save") {
                using (var picker = new SaveFileDialog {
                    Title = "Save CodePack document", FileName = args[1],
                    Filter = args[1].EndsWith(".md") ? "Markdown (*.md)|*.md" : "Plain text (*.txt)|*.txt"
                }) {
                    if (ShowDialog(picker) == DialogResult.OK) PrintPath(picker.FileName);
                }
                return 0;
            }

            var launcher = System.Reflection.Assembly.GetExecutingAssembly().Location;
            var server = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "local-dist", "local", "server.js");
            if (!File.Exists(server)) throw new IOException("Extract the entire CodePack ZIP before opening CodePack.exe.");
            using (var child = Process.Start(new ProcessStartInfo {
                FileName = "node.exe", Arguments = Quote(server) + " " + Quote(launcher),
                UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true
            })) {
                var address = child.StandardOutput.ReadLine();
                if (String.IsNullOrEmpty(address) || !address.StartsWith("http://127.0.0.1:", StringComparison.Ordinal))
                    throw new IOException("Could not start the local CodePack service.");
                var edge = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                    "Microsoft", "Edge", "Application", "msedge.exe");
                if (File.Exists(edge)) {
                    try { Process.Start(edge, "--app=" + Quote(address)); return 0; }
                    catch (System.ComponentModel.Win32Exception) { /* Open the default browser below. */ }
                }
                Process.Start(new ProcessStartInfo(address) { UseShellExecute = true });
            }
            return 0;
        } catch (Exception error) {
            if (args.Length == 0) MessageBox.Show(error.Message + "\nCodePack requires Node.js 22 or newer on PATH.", "CodePack");
            return 1;
        }
    }

    private static void PrintPath(string path)
    {
        var text = Convert.ToBase64String(Encoding.UTF8.GetBytes(path)) + "\n";
        var bytes = Encoding.ASCII.GetBytes(text);
        using (var stdout = Console.OpenStandardOutput()) stdout.Write(bytes, 0, bytes.Length);
    }

    private static string Quote(string argument) { return "\"" + argument + "\""; }
}
