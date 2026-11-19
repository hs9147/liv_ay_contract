// C# binding for the Rust engine's C ABI (engine-rs/src/ffi.rs). Written for Unity
// (netstandard2.1, Mono and IL2CPP) as well as plain .NET: strings go across as
// NUL-terminated UTF-8 byte arrays rather than relying on marshaller support for
// LPUTF8Str, and every returned string is copied and freed immediately.
//
// Results are JSON envelopes: {"ok": <value>} or {"error": {"code", "message"}}.
// Parsing them is the caller's choice (Newtonsoft in Unity, System.Text.Json elsewhere).
using System;
using System.Runtime.InteropServices;
using System.Text;

namespace Livay.Engine.Native
{
    public sealed class LivayEngine : IDisposable
    {
#if UNITY_IOS && !UNITY_EDITOR
        const string Lib = "__Internal"; // iOS links liblivay_engine.a statically
#else
        const string Lib = "livay_engine"; // liblivay_engine.dylib / .so, livay_engine.dll
#endif

        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_engine_new(byte[] definitionJson, out IntPtr errorOut);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern void livay_engine_free(IntPtr engine);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern void livay_string_free(IntPtr s);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_initial_state(IntPtr engine);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_apply(IntPtr engine, byte[] stateJson, byte[] commandJson);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_legal_moves(IntPtr engine, byte[] stateJson, byte[] player);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_playable_moves(IntPtr engine, byte[] stateJson);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_view(IntPtr engine, byte[] stateJson, byte[] viewer);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_replay(IntPtr engine, byte[] commandsJson);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        static extern IntPtr livay_version();

        IntPtr _handle;

        LivayEngine(IntPtr handle) { _handle = handle; }

        /// <summary>Parses a Game Definition. Throws with the error envelope when it cannot be executed.</summary>
        public static LivayEngine Load(string definitionJson)
        {
            var handle = livay_engine_new(Utf8(definitionJson), out var error);
            if (handle == IntPtr.Zero) throw new ArgumentException(Take(error) ?? "livay_engine_new failed");
            return new LivayEngine(handle);
        }

        public static string Version() => Take(livay_version());

        public string InitialState() => Take(livay_initial_state(Handle));
        public string Apply(string stateJson, string commandJson) => Take(livay_apply(Handle, Utf8(stateJson), Utf8(commandJson)));
        /// <summary>Legal moves for <paramref name="player"/>, or for the active player when null.</summary>
        public string LegalMoves(string stateJson, string player = null) => Take(livay_legal_moves(Handle, Utf8(stateJson), player == null ? null : Utf8(player)));
        public string PlayableMoves(string stateJson) => Take(livay_playable_moves(Handle, Utf8(stateJson)));
        public string View(string stateJson, string viewer) => Take(livay_view(Handle, Utf8(stateJson), Utf8(viewer)));
        public string Replay(string commandsJson) => Take(livay_replay(Handle, Utf8(commandsJson)));

        IntPtr Handle => _handle != IntPtr.Zero ? _handle : throw new ObjectDisposedException(nameof(LivayEngine));

        public void Dispose()
        {
            if (_handle != IntPtr.Zero) { livay_engine_free(_handle); _handle = IntPtr.Zero; }
            GC.SuppressFinalize(this);
        }

        ~LivayEngine() { if (_handle != IntPtr.Zero) livay_engine_free(_handle); }

        static byte[] Utf8(string s)
        {
            var n = Encoding.UTF8.GetByteCount(s);
            var buf = new byte[n + 1]; // trailing NUL
            Encoding.UTF8.GetBytes(s, 0, s.Length, buf, 0);
            return buf;
        }

        static string Take(IntPtr p)
        {
            if (p == IntPtr.Zero) return null;
            try
            {
                int len = 0;
                while (Marshal.ReadByte(p, len) != 0) len++;
                var bytes = new byte[len];
                Marshal.Copy(p, bytes, 0, len);
                return Encoding.UTF8.GetString(bytes);
            }
            finally { livay_string_free(p); }
        }
    }
}
