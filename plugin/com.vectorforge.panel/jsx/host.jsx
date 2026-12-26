// VectorForge host script (ExtendScript / ES3). ASCII only.
// Every function returns "OK|..." or "ERR|code|detail" so the panel can show a message.

function VF_matchName(name) {
    // SVG ids arrive as "VF_01_FF8800" or, after Illustrator decodes underscores, "VF 01 FF8800"
    var m = /^VF[ _](\d+)[ _]([0-9A-Fa-f]{6})/.exec(String(name));
    return m ? { index: parseInt(m[1], 10), hex: m[2].toUpperCase() } : null;
}

function VF_collectGroups(container, out) {
    var items = container.groupItems, i, g, m;
    for (i = 0; i < items.length; i++) {
        g = items[i];
        m = VF_matchName(g.name);
        if (m) { out.push({ item: g, index: m.index, hex: m.hex }); }
        else { VF_collectGroups(g, out); }
    }
}

function VF_collectLayers(container, out) {
    var ls = container.layers, i, m;
    for (i = 0; i < ls.length; i++) {
        m = VF_matchName(ls[i].name);
        if (m) { out.push({ item: ls[i], index: m.index, hex: m.hex, isLayer: true }); }
        else { VF_collectLayers(ls[i], out); VF_collectGroups(ls[i], out); }
    }
}

function VF_pad(n) { return (n < 10 ? "0" : "") + n; }

function VF_distribute(found, parent) {
    // lowest index first: each new sublayer is added on top, so stacking order is preserved
    found.sort(function (a, b) { return a.index - b.index; });
    var i, t, layer, kids, k, made = 0;
    for (i = 0; i < found.length; i++) {
        t = found[i];
        if (t.isLayer) {
            t.item.name = VF_pad(t.index) + " #" + t.hex;
            try { t.item.move(parent, ElementPlacement.PLACEATBEGINNING); } catch (e1) {}
            made++;
            continue;
        }
        layer = parent.layers.add();
        layer.name = VF_pad(t.index) + " #" + t.hex;
        kids = t.item.pageItems;
        for (k = kids.length - 1; k >= 0; k--) {
            kids[k].move(layer, ElementPlacement.PLACEATBEGINNING);
        }
        try { t.item.remove(); } catch (e2) {}
        made++;
    }
    return made;
}

function VF_removeIfEmpty(item) {
    try { if (item.pageItems.length === 0) { item.remove(); } } catch (e) {}
}

function VF_place(svgPath, meta) {
    try {
        var f = new File(svgPath);
        if (!f.exists) { return "ERR|nofile|" + svgPath; }
        var doc, parent, found = [], made, group, i;

        if (meta.newDoc || app.documents.length === 0) {
            // Open the SVG as its own document and turn its groups into layers there.
            doc = app.open(f);
            var originals = [];
            for (i = 0; i < doc.layers.length; i++) { originals.push(doc.layers[i]); }
            for (i = 0; i < originals.length; i++) {
                var mm = VF_matchName(originals[i].name);
                if (mm) { found.push({ item: originals[i], index: mm.index, hex: mm.hex, isLayer: true }); }
                else { VF_collectLayers(originals[i], found); VF_collectGroups(originals[i], found); }
            }
            if (found.length === 0) { return "ERR|nogroups|open"; }
            parent = doc.layers.add();
            parent.name = meta.name;
            made = VF_distribute(found, parent);
            for (i = 0; i < originals.length; i++) {
                try {
                    if (!VF_matchName(originals[i].name) && originals[i].pageItems.length === 0 && originals[i].layers.length === 0) { originals[i].remove(); }
                } catch (e3) {}
            }
            return "OK|" + made + "|new";
        }

        doc = app.activeDocument;
        parent = doc.layers.add();
        parent.name = meta.name;
        var placedVia = "import";
        try {
            group = parent.groupItems.createFromFile(f);
            var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect; // [left, top, right, bottom]
            group.position = [ab[0] + ((ab[2] - ab[0]) - group.width) / 2, ab[1] - ((ab[1] - ab[3]) - group.height) / 2];
            VF_collectGroups(group, found);
            var selfMatch = VF_matchName(group.name);
            if (found.length === 0 && selfMatch) { found.push({ item: group, index: selfMatch.index, hex: selfMatch.hex }); }
        } catch (eImport) {
            // Fallback: open the SVG separately, copy everything, paste into the target layer.
            placedVia = "paste";
            var src = app.open(f);
            app.executeMenuCommand("selectall");
            app.copy();
            src.close(SaveOptions.DONOTSAVECHANGES);
            app.activeDocument = doc;
            doc.activeLayer = parent;
            app.paste();
            var sel = doc.selection, s, sm;
            for (s = 0; s < sel.length; s++) {
                if (sel[s].typename === "GroupItem") {
                    sm = VF_matchName(sel[s].name);
                    if (sm) { found.push({ item: sel[s], index: sm.index, hex: sm.hex }); }
                    else { VF_collectGroups(sel[s], found); }
                }
            }
            doc.selection = null;
        }
        if (found.length === 0) { return "ERR|nogroups|" + placedVia; }
        made = VF_distribute(found, parent);
        if (group) { VF_removeIfEmpty(group); }
        var gi = parent.groupItems;
        for (i = gi.length - 1; i >= 0; i--) { VF_removeIfEmpty(gi[i]); }
        return "OK|" + made + "|" + placedVia;
    } catch (e) {
        return "ERR|exception|" + e.message + " (line " + e.line + ")";
    }
}

function VF_exportArtboardPNG(path, maxSide) {
    try {
        if (app.documents.length === 0) { return "ERR|nodoc|"; }
        var doc = app.activeDocument;
        var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
        var w = ab[2] - ab[0], h = ab[1] - ab[3], pct = 100;
        if (Math.max(w, h) * pct / 100 > maxSide) { pct = maxSide / Math.max(w, h) * 100; }
        var o = new ExportOptionsPNG24();
        o.artBoardClipping = true; o.transparency = false; o.antiAliasing = true;
        o.horizontalScale = pct; o.verticalScale = pct;
        doc.exportFile(new File(path), ExportType.PNG24, o);
        return "OK|" + path;
    } catch (e) {
        return "ERR|exception|" + e.message;
    }
}

function VF_save(fmt) {
    try {
        if (app.documents.length === 0) { return "ERR|nodoc|"; }
        var doc = app.activeDocument;
        var f = File.saveDialog("VectorForge - save as ." + fmt);
        if (!f) { return "OK|cancel"; }
        var p = f.fsName;
        if (p.toLowerCase().slice(-(fmt.length + 1)) !== "." + fmt) { f = new File(p + "." + fmt); }
        if (fmt === "ai") {
            var so = new IllustratorSaveOptions();
            so.pdfCompatible = true; so.embedICCProfile = true;
            doc.saveAs(f, so);
        } else if (fmt === "pdf") {
            var po = new PDFSaveOptions();
            po.preserveEditability = true; po.acrobatLayers = true;
            doc.saveAs(f, po);
        } else if (fmt === "eps") {
            doc.saveAs(f, new EPSSaveOptions());
        } else if (fmt === "svg") {
            doc.exportFile(f, ExportType.SVG, new ExportOptionsSVG());
        } else {
            return "ERR|badformat|" + fmt;
        }
        return "OK|" + f.fsName;
    } catch (e) {
        return "ERR|exception|" + e.message;
    }
}

function VF_info() {
    try {
        return "OK|" + app.version + "|" + app.documents.length;
    } catch (e) { return "ERR|exception|" + e.message; }
}
