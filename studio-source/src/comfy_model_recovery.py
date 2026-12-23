"""Bounded recovery for a confirmed, output-free native model-reader failure."""


class ComfyError(RuntimeError):
    pass


class ModelReadError(ComfyError):
    pass


_READER_ERRORS = {"hostbuf_file_reader_read failed", "HostBuffer.read_file_slice failed"}


def reader_failure(history):
    if (not isinstance(history, dict) or history.get("outputs") != {}
            or not isinstance(history.get("status"), dict)):
        return False
    status = history["status"]
    if status.get("status_str") != "error" or not isinstance(status.get("messages"), list):
        return False
    errors = []
    for message in status["messages"]:
        if not isinstance(message, (list, tuple)) or len(message) != 2:
            return False
        kind, item = message
        if kind == "execution_error":
            if not isinstance(item, dict) or not isinstance(item.get("exception_message"), str):
                return False
            errors.append(item["exception_message"])
        elif kind == "execution_interrupted":
            return False
    return bool(errors) and all(error in _READER_ERRORS for error in errors)


def one_reader_retry(operation, recover, *, allowed):
    try:
        return operation()
    except ModelReadError:
        if not allowed or not recover():
            raise
    return operation()  # Exactly once; let any second failure reach the caller.
