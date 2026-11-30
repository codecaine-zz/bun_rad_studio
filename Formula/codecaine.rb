# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.6"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.6/bun-rad-studio-v1.6.6-macos-arm64.tar.gz"
      sha256 "1ed9f6daca4f834a5c11c0fb438c64106e9aa7e53486f1c220756fb62abe1451"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.6/bun-rad-studio-v1.6.6-macos-x64.tar.gz"
      sha256 "b5499524beaa8807a7f40150918eef02d1021ee989cd5e852336e634637af217"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.6/bun-rad-studio-v1.6.6-linux-arm64.tar.gz"
      sha256 "fbe3cf458cc15ba5175206a1f72b4f8e12056e5adfef52eb9a6d5c1d24320ad9"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.6/bun-rad-studio-v1.6.6-linux-x64.tar.gz"
      sha256 "6bacbbf6dde0d96108e13c6dd2e67e3ea2debda8c1b8db38124a4babba20a98c"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
