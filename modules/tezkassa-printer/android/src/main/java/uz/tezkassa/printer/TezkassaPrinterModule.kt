package uz.tezkassa.printer

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.os.SystemClock
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.RectF
import android.graphics.Paint
import android.util.Base64
import android.graphics.Canvas
import android.graphics.Color
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.OutputStream
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class TezkassaPrinterModule : Module() {
  private val socketBusy = AtomicBoolean(false)
  private fun adapter() = (appContext.reactContext?.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
    ?: throw IllegalStateException("Bluetooth mavjud emas")
  private fun <T> socket(address: String, block: (BluetoothSocket) -> T): T {
    check(socketBusy.compareAndSet(false,true)) { "Avvalgi printer amali tugamagan. Biroz kuting." }
    try {
      val a = adapter()
      check(a.isEnabled) { "Bluetooth yoqilmagan" }
      val device = a.bondedDevices.firstOrNull { it.address == address }
        ?: error("Avval Android sozlamalarida printerni juftlang")
      check(device.type != BluetoothDevice.DEVICE_TYPE_LE) { "Bu BLE qurilma. Bluetooth Classic SPP printer kerak." }
      val uuid = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
      val timer = Executors.newSingleThreadScheduledExecutor()
      val deadline = SystemClock.elapsedRealtime() + 28000L
      fun connect(secure: Boolean, limit: Long): BluetoothSocket {
        val remaining = deadline - SystemClock.elapsedRealtime()
        if (remaining <= 0) throw IOException("Bluetooth vaqti tugadi")
        val candidate = if (secure) device.createRfcommSocketToServiceRecord(uuid)
          else device.createInsecureRfcommSocketToServiceRecord(uuid)
        val attemptTimeout = timer.schedule({ runCatching { candidate.close() } }, minOf(limit,remaining), TimeUnit.MILLISECONDS)
        try {
          candidate.connect()
          return candidate
        } catch (e: Exception) {
          runCatching { candidate.close() }
          throw e
        } finally { attemptTimeout.cancel(false) }
      }
      try {
        // Some paired Classic SPP printers only expose the insecure RFCOMM channel.
        // Retry only the connection, NEVER a partially sent receipt.
        val s = try { connect(true, 9000L) } catch (_: IOException) { connect(false, 19000L) }
        try {
          val remaining = deadline - SystemClock.elapsedRealtime()
          if (remaining <= 0) throw IOException("Bluetooth vaqti tugadi")
          val timeout = timer.schedule({ runCatching { s.close() } }, remaining, TimeUnit.MILLISECONDS)
          try { return block(s) } finally { timeout.cancel(false) }
        } finally { runCatching { s.close() } }
      } finally { timer.shutdownNow() }
    } finally { socketBusy.set(false) }
  }

  // Raster bands avoid relying on printer code pages for Uzbek product names.
  private fun bitmap(out: OutputStream, image: Bitmap) {
    val rowBytes = (image.width + 7) / 8
    val pixels = IntArray(image.width)
    for (top in 0 until image.height step 96) {
      val height = minOf(96, image.height - top)
      out.write(byteArrayOf(29, 118, 48, 0, (rowBytes and 255).toByte(), (rowBytes shr 8).toByte(), (height and 255).toByte(), (height shr 8).toByte()))
      val bytes = ByteArray(rowBytes * height)
      for (y in 0 until height) {
        image.getPixels(pixels, 0, image.width, 0, top + y, image.width, 1)
        for (x in pixels.indices) {
          val c = pixels[x]
          if ((Color.red(c) + Color.green(c) + Color.blue(c)) / 3 < 140) {
            val i = y * rowBytes + x / 8
            bytes[i] = (bytes[i].toInt() or (128 shr (x % 8))).toByte()
          }
        }
      }
      out.write(bytes)
      out.flush()
    }
  }
  private fun text(out: OutputStream, value: String, width: Int, center: Boolean = false) {
    val paint = TextPaint().apply { color = Color.BLACK; textSize = if (center) 31f else 22f; isAntiAlias = true; isFakeBoldText = center }
    val layout = StaticLayout.Builder.obtain(value, 0, value.length, paint, width - 16)
      .setAlignment(if (center) Layout.Alignment.ALIGN_CENTER else Layout.Alignment.ALIGN_NORMAL).setIncludePad(true).build()
    require(layout.height <= 24000) { "Chek juda uzun" }
    val image = Bitmap.createBitmap(width, maxOf(1, layout.height + 12), Bitmap.Config.ARGB_8888)
    try {
      val c = Canvas(image)
      c.drawColor(Color.WHITE)
      c.translate(8f, 6f)
      layout.draw(c)
      bitmap(out, image)
    } finally { image.recycle() }
  }
  // Decode and validate before opening a printer socket. Render on white
  // and center with preserved aspect ratio for both paper sizes.
  private fun logo(data: String, width: Int): Bitmap? {
    if (data.isEmpty()) return null
    require(data.length <= 100000 && (data.startsWith("data:image/jpeg;base64,") || data.startsWith("data:image/png;base64,")))
    val raw = Base64.decode(data.substringAfter(','), Base64.DEFAULT)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(raw, 0, raw.size, bounds)
    require(bounds.outWidth in 1..480 && bounds.outHeight in 1..480) { "Logotip o‘lchami noto‘g‘ri" }
    val src = BitmapFactory.decodeByteArray(raw, 0, raw.size) ?: error("Logotip ochilmadi")
    try {
      val ratio = minOf((width - 32) * 0.70f / src.width, 176f / src.height)
      val w = maxOf(1f, src.width * ratio)
      val h = maxOf(1f, src.height * ratio)
      val image = Bitmap.createBitmap(width, kotlin.math.ceil(h).toInt() + 16, Bitmap.Config.ARGB_8888)
      val c = Canvas(image)
      c.drawColor(Color.WHITE)
      c.drawBitmap(src, null, RectF((width-w)/2, 8f, (width+w)/2, 8f+h), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
      return image
    } finally { src.recycle() }
  }
  private fun qr(out: OutputStream, rows: List<String>, width: Int) {
    if (rows.isEmpty()) return
    require(rows.size <= 177 && rows.all { it.length == rows.size && it.all { ch -> ch == '0' || ch == '1' } })
    val scale = minOf(5, width / (rows.size + 8))
    require(scale > 0)
    val image = Bitmap.createBitmap(width, (rows.size + 8)*scale, Bitmap.Config.ARGB_8888)
    try {
      val c = Canvas(image)
      c.drawColor(Color.WHITE)
      val p = android.graphics.Paint().apply { color = Color.BLACK }
      val start = (width - rows.size * scale) / 2f
      rows.forEachIndexed { y, row -> row.forEachIndexed { x, v ->
        if (v == '1') c.drawRect(start+x*scale, ((y+4)*scale).toFloat(), start+(x+1)*scale, ((y+5)*scale).toFloat(), p)
      }}
      bitmap(out,image)
    } finally { image.recycle() }
  }
  override fun definition() = ModuleDefinition {
    Name("TezkassaPrinter")
    AsyncFunction("paired") {
      val a = adapter()
      check(a.isEnabled) { "Bluetooth yoqilmagan" }
      a.bondedDevices.filter { it.type != BluetoothDevice.DEVICE_TYPE_LE }
        .map { mapOf("name" to (it.name ?: "Bluetooth"), "address" to it.address) }
        .sortedBy { it["name"] }
    }
    AsyncFunction("connect") { address: String ->
      socket(address) { true }
    }
    AsyncFunction("printBranded") { address: String, header: String, data: String, value: String, rows: List<String>, width: Int ->
      require(width == 384 || width == 576)
      require(header.length in 1..80 && value.length <= 12000)
      val image = logo(data, width)
      try {
        socket(address) { s ->
          val out = s.outputStream
          out.write(byteArrayOf(27,64))
          if (image != null) bitmap(out, image)
          text(out, header, width, true)
          text(out, value, width)
          qr(out, rows, width)
          out.write(byteArrayOf(10,10,10))
          out.flush()
        }
      } finally { image?.recycle() }
      true
    }
    AsyncFunction("print") { address: String, value: String, rows: List<String>, width: Int ->
      require(width == 384 || width == 576)
      require(value.length <= 12000)
      socket(address) { s ->
        val out=s.outputStream
        out.write(byteArrayOf(27,64))
        text(out,value,width)
        qr(out,rows,width)
        out.write(byteArrayOf(10,10,10))
        out.flush()
      }
      true
    }
  }
}
