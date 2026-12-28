from zipfile import ZipFile

from deploy.zerogpu.package_space import build


def test_minimal_space(tmp_path):
    build(tmp_path)
    assert {p.name for p in tmp_path.iterdir()} == {
        "app.py",
        "requirements.txt",
        "engine.zip",
    }
    with ZipFile(tmp_path / "engine.zip") as archive:
        assert "engine/chat.py" in archive.namelist()
        for name in archive.namelist():
            assert name.startswith("engine/") and name.endswith(".py")
            compile(archive.read(name), name, "exec")
    compile((tmp_path / "app.py").read_bytes(), "app.py", "exec")
