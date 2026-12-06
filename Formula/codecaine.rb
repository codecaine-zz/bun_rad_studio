# typed: false
# frozen_string_literal: true

require_relative "codecaine-utility-suite"

class Codecaine < CodecaineUtilitySuite
  desc "Short alias formula for Codecaine Utility Suite"
  homepage "https://github.com/codecaine-zz/bun_rad_studio"
  version "1.6.7"
  license "MIT"

  head do
    url "https://github.com/codecaine-zz/bun_rad_studio.git", branch: "main"
    depends_on "bun"
  end

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.7/bun-rad-studio-v1.6.7-macos-arm64.tar.gz"
      sha256 "6c2244a5b8b2f5fbd189e586c6a01e6a4511a45fa169a38cb49f5eb51362fcea"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.7/bun-rad-studio-v1.6.7-macos-x64.tar.gz"
      sha256 "3ebfee42ca03d1a8499ffcb0c9c1293bf92dd5eabf2426e66c7d290d9009ca83"
    end
  end

  on_linux do
    # Desktop GUI studios use webview-bun backed by GTK4 + WebKitGTK-6.0
    depends_on "gtk4"

    if Hardware::CPU.arm?
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.7/bun-rad-studio-v1.6.7-linux-arm64.tar.gz"
      sha256 "3f30c13ad7910e836d7fb30369ad187d0702d4494864e01745fe0388b446e8f2"
    else
      url "https://github.com/codecaine-zz/bun_rad_studio/releases/download/v1.6.7/bun-rad-studio-v1.6.7-linux-x64.tar.gz"
      sha256 "b51d0db7366fe3a59ccb2cc4c181b68dcce47ae5f729933c28ad7f12996f19a4"
    end
  end

  conflicts_with "codecaine-utility-suite", because: "both install the codecaine suite commands"
end
